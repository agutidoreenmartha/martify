import { useEffect, useRef, useState } from "react";
import { request, BACKEND_DOWN, fileUrl, LOCAL } from "./api";
import { requestPersistentStorage } from "./localApi";
import AuthPage from "./AuthPage";
import Settings from "./Settings";
import Upload from "./upload";
import { APP_NAME } from "./Config";
import {
  HomeIcon,
  HeartIcon,
  UploadIcon,
  SettingsIcon,
  LibraryIcon,
  PlusIcon,
  MusicIcon,
  PlayIcon,
  PauseIcon,
  TrashIcon,
  CloseIcon,
  PencilIcon,
  ShuffleIcon,
  RepeatIcon,
  MoonIcon,
  SkipBackIcon,
  SkipForwardIcon,
  VolumeIcon,
  MicIcon,
  ClockIcon,
  BarChartIcon,
  QueueIcon,
  MoreIcon,
  MenuIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from "./Icons";
import Lyrics from "./Lyrics";
import Queue from "./Queue";
import Cover from "./Cover";
import { prepareCover } from "./imageTools";
import { hueFor, gradientFor } from "./colors";
import EditSongDialog from "./EditSongDialog";

const DEFAULT_SETTINGS = {
  theme: "dark",
  autoplay: true,
  volume: 0.8,
  speed: 1,          // playback speed
  shuffle: false,
  repeat: "off",     // "off", "all" or "one"
};
const LIKED_GRADIENT = "linear-gradient(135deg, #5b3df5, #b9c4f7)";

// [value, label] pairs for the sort menu
const SORT_OPTIONS = [
  ["default", "Default order"],
  ["title", "Title (A-Z)"],
  ["artist", "Artist (A-Z)"],
  ["shortest", "Shortest first"],
  ["longest", "Longest first"],
  ["newest", "Recently added"],
];

// Minutes offered by the sleep timer
const SLEEP_OPTIONS = [5, 15, 30, 45, 60];

// Read something saved in the browser, or use a fallback
function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// 185 seconds -> "3:05"
function formatTime(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) return "0:00";
  const whole = Math.floor(totalSeconds);
  const minutes = Math.floor(whole / 60);
  const seconds = String(whole % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

// 680 seconds -> "11 min 20 sec"
function formatTotal(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours} hr ${minutes} min`;
  return `${minutes} min ${seconds} sec`;
}

// (3, "song") -> "3 songs", (1, "song") -> "1 song"
function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// Returns a sorted copy of the list ("default" keeps the original order)
function sortSongs(list, sortBy) {
  const copy = [...list];
  const artistOf = (song) => (song.artist ? song.artist.name : "");
  if (sortBy === "title") copy.sort((a, b) => a.title.localeCompare(b.title));
  if (sortBy === "artist") copy.sort((a, b) => artistOf(a).localeCompare(artistOf(b)));
  if (sortBy === "shortest") copy.sort((a, b) => a.durationSeconds - b.durationSeconds);
  if (sortBy === "longest") copy.sort((a, b) => b.durationSeconds - a.durationSeconds);
  if (sortBy === "newest") {
    copy.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  return copy;
}

/* ------------------------------------------------------------------ */
/*  App: decides between the login page and the main screen            */
/* ------------------------------------------------------------------ */
export default function App() {
  // On the phone there is no login: you are always the same person
  const [user, setUser] = useState(() =>
    LOCAL ? { id: 1, username: "Me", email: "" } : loadJson("user", null)
  );
  const [settings, setSettings] = useState(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson("settings", {}),
  }));

  // Apply the theme and remember the settings in the browser
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    localStorage.setItem("settings", JSON.stringify(settings));
  }, [settings]);

  // Show the app name in the browser tab
  useEffect(() => {
    document.title = APP_NAME;
  }, []);

  // On the phone, ask the browser to keep the songs safe when space runs low
  useEffect(() => {
    if (LOCAL) requestPersistentStorage();
  }, []);

  function saveUser(u) {
    setUser(u);
    localStorage.setItem("user", JSON.stringify(u));
  }

  // The login reply holds the token plus the user's details
  function handleLogin(data) {
    localStorage.setItem("token", data.token);
    saveUser({ id: data.id, username: data.username, email: data.email });
  }

  function logout() {
    setUser(null);
    localStorage.removeItem("user");
    localStorage.removeItem("token");
  }

  function updateSettings(changes) {
    setSettings((prev) => ({ ...prev, ...changes }));
  }

  if (!user) {
    return <AuthPage onLogin={handleLogin} />;
  }

  return (
    <Main
      user={user}
      saveUser={saveUser}
      logout={logout}
      settings={settings}
      updateSettings={updateSettings}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  Main: sidebar, song lists, playlists, likes, settings and player   */
/* ------------------------------------------------------------------ */
function Main({ user, saveUser, logout, settings, updateSettings }) {
  // which screen we are on: home, liked, playlist, upload or settings
  const [view, setView] = useState({ type: "home" });

  const [songs, setSongs] = useState([]);           // songs for home / playlist views
  const [likedSongs, setLikedSongs] = useState([]); // this user's liked songs
  const [recentSongs, setRecentSongs] = useState([]); // recently played, newest first
  const [queue, setQueue] = useState([]);           // songs waiting to play next: { key, song }
  const [context, setContext] = useState([]);      // the list the current song was started from
  const [openMenuId, setOpenMenuId] = useState(null); // the song whose ... menu is open
  const [menuOpen, setMenuOpen] = useState(false);    // the side menu, on small screens
  const [playerOpen, setPlayerOpen] = useState(false); // the full-screen player, on small screens
  const [topEntries, setTopEntries] = useState([]);   // most played: { song, plays } items
  const [playlists, setPlaylists] = useState([]);   // this user's playlists
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);    // change it to reload the list
  const [editingSong, setEditingSong] = useState(null); // the song in the edit pop-up, if any

  // ----- sorting and sleep timer -----
  const [sortBy, setSortBy] = useState("default");
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const [sleepEndsAt, setSleepEndsAt] = useState(null);   // the time (in ms) when playback stops
  const [sleepAfterSong, setSleepAfterSong] = useState(false);
  const [lyricsReturnView, setLyricsReturnView] = useState({ type: "home" }); // where the lyrics page goes back to
  const [now, setNow] = useState(Date.now());              // ticks every second while a timer runs

  // ----- Your Library (sidebar) -----
  const [libraryFilter, setLibraryFilter] = useState("");
  const [showNewPlaylist, setShowNewPlaylist] = useState(false);
  const [newPlaylist, setNewPlaylist] = useState("");

  // ----- player -----
  const audioRef = useRef(null);
  const historyRef = useRef([]); // songs played before this one, used by Previous in shuffle
  const playRecordedRef = useRef(false); // has the current play already been counted?
  const queueKeyRef = useRef(0);         // gives every queue entry its own key
  const coverInputRef = useRef(null);    // the hidden box that picks a playlist cover
  const [currentSong, setCurrentSong] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerError, setPlayerError] = useState("");

  const likedIds = new Set(likedSongs.map((s) => s.id));
  // Most played comes with play counts; keep the songs and the counts apart
  const topSongs = topEntries.map((entry) => entry.song);
  const playsById = {};
  topEntries.forEach((entry) => {
    playsById[entry.song.id] = entry.plays;
  });

  const baseSongs =
    view.type === "liked"
      ? likedSongs
      : view.type === "recent"
      ? recentSongs
      : view.type === "top"
      ? topSongs
      : songs;
  const shownSongs = sortSongs(baseSongs, sortBy);

  // ----- things the playlist page needs -----
  const isLikedView = view.type === "liked";
  const isListView =
    isLikedView || view.type === "playlist" || view.type === "recent" || view.type === "top";
  const headerName = isLikedView
    ? "Liked Songs"
    : view.type === "playlist"
    ? view.name
    : view.type === "recent"
    ? "Recently played"
    : view.type === "top"
    ? "Most played"
    : "";
  const headerKind = isLikedView || view.type === "playlist" ? "Playlist" : "Your listening";
  const currentPlaylist =
    view.type === "playlist" ? playlists.find((p) => p.id === view.id) : null;
  const totalSeconds = shownSongs.reduce((sum, s) => sum + s.durationSeconds, 0);
  const playingFromHere =
    currentSong !== null && shownSongs.some((s) => s.id === currentSong.id);
  const playingNow = isPlaying && playingFromHere;

  // ----- the library list, narrowed by the filter box -----
  const filter = libraryFilter.trim().toLowerCase();
  const visiblePlaylists = playlists.filter((p) => p.name.toLowerCase().includes(filter));
  const showLikedInLibrary = !filter || "liked songs".includes(filter);

  async function loadPlaylists() {
    const res = await request("/playlists");
    if (res.ok) setPlaylists(res.data);
  }

  async function loadLikes() {
    const res = await request(`/users/${user.id}/likes`);
    if (res.ok) setLikedSongs(res.data);
  }

  // Load this user's playlists and likes once
  useEffect(() => {
    request("/playlists").then((res) => {
      if (res.ok) setPlaylists(res.data);
    });
    request(`/users/${user.id}/likes`).then((res) => {
      if (res.ok) setLikedSongs(res.data);
    });
  }, [user.id]);

  // Load the songs for the current screen
  useEffect(() => {
    let path = null;
    if (view.type === "home") {
      path = search.trim()
        ? `/songs?search=${encodeURIComponent(search)}`
        : "/songs";
    }
    if (view.type === "playlist") {
      path = `/playlists/${view.id}/songs`;
    }
    if (!path) return; // liked, upload and settings screens load differently

    request(path).then((res) => {
      if (res.status === 0) {
        setError(BACKEND_DOWN);
        return;
      }
      setError("");
      setSongs(res.ok ? res.data : []);
    });
  }, [view, search, reloadKey]);

  // Load the history pages (recently played and most played)
  useEffect(() => {
    if (view.type === "recent") {
      request(`/users/${user.id}/recent`).then((res) => {
        if (res.ok) setRecentSongs(res.data);
      });
    }
    if (view.type === "top") {
      request(`/users/${user.id}/top`).then((res) => {
        if (res.ok) setTopEntries(res.data);
      });
    }
  }, [view, user.id, reloadKey]);

  // Keep the audio volume in sync with the setting
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = settings.volume;
  }, [settings.volume]);

  // Keep the playback speed in sync. A new song resets the speed, so set the default too.
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.defaultPlaybackRate = settings.speed;
      audio.playbackRate = settings.speed;
    }
  }, [settings.speed]);

  // Sleep timer: check every second and pause when the time is up
  useEffect(() => {
    if (!sleepEndsAt) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= sleepEndsAt) {
        audioRef.current.pause();
        setSleepEndsAt(null);
        setNotice("Sleep timer ended. Playback paused.");
        setTimeout(() => setNotice(""), 4000);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [sleepEndsAt]);

  // Keyboard shortcuts (ignored while you are typing in a box)
  useEffect(() => {
    function onKey(e) {
      const tag = e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Space" && tag === "BUTTON") return; // the button handles its own click

      const audio = audioRef.current;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight") {
        audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
      } else if (e.key === "ArrowLeft") {
        audio.currentTime = Math.max(0, audio.currentTime - 5);
      } else if (e.key === "n") {
        playNext();
      } else if (e.key === "p") {
        playPrevious();
      } else if (e.key === "s") {
        toggleShuffle();
      } else if (e.key === "r") {
        cycleRepeat();
      } else if (e.key === "l") {
        toggleLyrics();
      } else if (e.key === "q") {
        toggleQueue();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Show the song in the computer's media controls and let the keyboard media keys work
  useEffect(() => {
    if (!("mediaSession" in navigator) || !currentSong) return;
    navigator.mediaSession.metadata = new window.MediaMetadata({
      title: currentSong.title,
      artist: currentSong.artist ? currentSong.artist.name : "",
      album: APP_NAME,
    });
  }, [currentSong]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    session.setActionHandler("play", () => audioRef.current.play());
    session.setActionHandler("pause", () => audioRef.current.pause());
    session.setActionHandler("nexttrack", () => playNext());
    session.setActionHandler("previoustrack", () => playPrevious());
    return () => {
      session.setActionHandler("play", null);
      session.setActionHandler("pause", null);
      session.setActionHandler("nexttrack", null);
      session.setActionHandler("previoustrack", null);
    };
  });

  /* ---------- player functions ---------- */

  function togglePlay() {
    const audio = audioRef.current;
    if (!currentSong) return;
    if (audio.paused) {
      audio.play();
    } else {
      audio.pause();
    }
  }

  function playSong(song, remember = true, forceRestart = false) {
    if (currentSong && currentSong.id === song.id) {
      if (forceRestart) {
        // the same song was queued: start it again from the beginning
        audioRef.current.currentTime = 0;
        playRecordedRef.current = false;
        audioRef.current.play();
      } else {
        togglePlay();
      }
      return;
    }
    const audio = audioRef.current;
    setPlayerError("");
    playRecordedRef.current = false; // a new song starts counting from zero
    if (currentSong && remember) {
      historyRef.current.push(currentSong.id); // so Previous can go back in shuffle
      if (historyRef.current.length > 50) historyRef.current.shift();
    }
    setCurrentSong(song);
    setCurrentTime(0);
    audio.src = fileUrl(song.audioUrl);
    audio.play().catch(() => {
      // the error event on the audio element shows the message
    });
  }

  // The big green button on a playlist page
  function playAll() {
    if (shownSongs.length === 0) return;
    if (playingFromHere) {
      togglePlay(); // already playing from this list: pause or resume
    } else {
      setContext(shownSongs); // carry on with this list when the song ends
      playSong(shownSongs[0]);
    }
  }

  // Works out which song comes after the current one
  function pickNext() {
    if (context.length === 0) return null;

    // A list with one song only repeats if Repeat is on "all"
    if (context.length === 1) {
      return settings.repeat === "all" ? context[0] : null;
    }

    // Shuffle: any song except the one playing now
    if (settings.shuffle) {
      let candidate;
      do {
        candidate = context[Math.floor(Math.random() * context.length)];
      } while (currentSong && candidate.id === currentSong.id);
      return candidate;
    }

    // Normal order
    const index = context.findIndex((s) => currentSong && s.id === currentSong.id);
    if (index >= 0 && index < context.length - 1) return context[index + 1];
    if (settings.repeat === "all") return context[0]; // back to the start
    return null;
  }

  function playNext() {
    // Songs you added to the queue come first
    if (queue.length > 0) {
      const [first, ...rest] = queue;
      setQueue(rest);
      playSong(first.song, true, true);
      return;
    }
    const next = pickNext();
    if (next) playSong(next);
  }

  function playPrevious() {
    const audio = audioRef.current;
    if (!currentSong) return;

    // More than 3 seconds in: Previous just restarts the song
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }

    if (settings.shuffle) {
      const previousId = historyRef.current.pop();
      const previous = context.find((s) => s.id === previousId);
      if (previous) {
        playSong(previous, false);
      } else {
        audio.currentTime = 0;
      }
      return;
    }

    const index = context.findIndex((s) => s.id === currentSong.id);
    if (index > 0) {
      playSong(context[index - 1]);
    } else {
      audio.currentTime = 0;
    }
  }

  function seek(e) {
    const newTime = Number(e.target.value);
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  }

  function toggleShuffle() {
    updateSettings({ shuffle: !settings.shuffle });
  }

  // off -> all -> one -> off
  function cycleRepeat() {
    const next =
      settings.repeat === "off" ? "all" : settings.repeat === "all" ? "one" : "off";
    updateSettings({ repeat: next });
  }

  function startSleepTimer(minutes) {
    setSleepAfterSong(false);
    setNow(Date.now());
    setSleepEndsAt(Date.now() + minutes * 60 * 1000);
    setSleepMenuOpen(false);
  }

  function sleepAtEndOfSong() {
    setSleepEndsAt(null);
    setSleepAfterSong(true);
    setSleepMenuOpen(false);
  }

  function cancelSleepTimer() {
    setSleepEndsAt(null);
    setSleepAfterSong(false);
    setSleepMenuOpen(false);
  }

  // Opens the lyrics or queue page, or goes back to where you were
  function togglePanel(type) {
    setPlayerOpen(false); // show the page, not the full-screen player
    if (view.type === type) {
      setView(lyricsReturnView);
      return;
    }
    // remember the page we came from (but not another panel)
    if (view.type !== "lyrics" && view.type !== "queue") setLyricsReturnView(view);
    setView({ type });
  }

  function toggleLyrics() {
    togglePanel("lyrics");
  }

  function toggleQueue() {
    togglePanel("queue");
  }

  /* ---------- the play queue ---------- */

  // Click on a song in a list: play it, and carry on with that list afterwards
  function playFromList(song) {
    setContext(shownSongs);
    playSong(song);
  }

  function addToQueue(song) {
    const key = ++queueKeyRef.current;
    setQueue((q) => [...q, { key, song }]);
    showNotice(`Added "${song.title}" to the queue`);
  }

  function playNextInQueue(song) {
    const key = ++queueKeyRef.current;
    setQueue((q) => [{ key, song }, ...q]);
    showNotice(`"${song.title}" will play next`);
  }

  function removeFromQueue(key) {
    setQueue((q) => q.filter((item) => item.key !== key));
  }

  function playFromQueue(item) {
    removeFromQueue(item.key);
    playSong(item.song, true, true);
  }

  // Jump to a time in the song (used when you click a synced lyric line)
  function seekTo(time) {
    audioRef.current.currentTime = time;
    setCurrentTime(time);
  }

  // Runs about four times a second while a song plays
  function handleTimeUpdate(e) {
    const time = e.target.currentTime;
    setCurrentTime(time);

    // Count a play once the song has been listened to for 10 seconds
    if (currentSong && !playRecordedRef.current && time >= 10) {
      playRecordedRef.current = true;
      request(`/users/${user.id}/plays/${currentSong.id}`, { method: "POST" });
    }
  }

  // Runs when a song finishes
  function handleEnded() {
    playRecordedRef.current = false; // the next play of a song counts again
    if (sleepAfterSong) {
      setSleepAfterSong(false);
      showNotice("Sleep timer: playback stopped after this song.");
      return;
    }
    if (settings.repeat === "one") {
      audioRef.current.currentTime = 0;
      audioRef.current.play();
      return;
    }
    if (settings.autoplay) playNext();
  }

  /* ---------- likes and playlists ---------- */

  function showNotice(text) {
    setNotice(text);
    setTimeout(() => setNotice(""), 2500);
  }

  async function toggleLike(song) {
    const path = `/users/${user.id}/likes/${song.id}`;
    if (likedIds.has(song.id)) {
      await request(path, { method: "DELETE" });
    } else {
      await request(path, { method: "POST" });
    }
    loadLikes();
  }

  async function addToPlaylist(playlistId, song) {
    const playlist = playlists.find((p) => String(p.id) === String(playlistId));
    const res = await request(`/playlists/${playlistId}/songs/${song.id}`, {
      method: "POST",
    });
    showNotice(
      res.ok ? `Added "${song.title}" to ${playlist.name}` : "Could not add the song."
    );
    loadPlaylists(); // refresh the song counts in the library
    if (view.type === "playlist" && String(view.id) === String(playlistId)) {
      setReloadKey((k) => k + 1);
    }
  }

  async function removeFromPlaylist(song) {
    await request(`/playlists/${view.id}/songs/${song.id}`, { method: "DELETE" });
    loadPlaylists();
    setReloadKey((k) => k + 1);
  }

  async function createPlaylist(e) {
    e.preventDefault();
    const name = newPlaylist.trim();
    if (!name) return;
    const res = await request("/playlists", {
      method: "POST",
      body: { name, isPublic: false },
    });
    if (res.ok) {
      setNewPlaylist("");
      setShowNewPlaylist(false);
      loadPlaylists();
      // open the new playlist straight away
      setView({ type: "playlist", id: res.data.id, name: res.data.name });
    } else {
      showNotice("Could not create the playlist.");
    }
  }

  // The owner picked a picture for the playlist
  async function handleCoverChosen(e) {
    const file = e.target.files[0];
    e.target.value = ""; // so the same picture can be chosen again later
    if (!file) return;

    // shrink it and make it a plain JPEG, or find out that it cannot be read
    const prepared = await prepareCover(file);
    if (!prepared) {
      showNotice("This picture cannot be read. Try a different JPG or PNG picture.");
      return;
    }

    const form = new FormData();
    form.append("cover", prepared);
    const res = await request(`/playlists/${view.id}/cover`, { method: "POST", body: form });
    if (res.ok) {
      loadPlaylists();
    } else {
      showNotice(
        res.status === 413
          ? "That picture is too big. The limit is 5 MB."
          : "Could not change the cover. Use a JPG, PNG or WEBP picture."
      );
    }
  }

  async function removePlaylistCover() {
    await request(`/playlists/${view.id}/cover`, { method: "DELETE" });
    loadPlaylists();
  }

  async function deleteCurrentPlaylist() {
    if (!window.confirm(`Delete the playlist "${view.name}"?`)) return;
    await request(`/playlists/${view.id}`, { method: "DELETE" });
    setView({ type: "home" });
    loadPlaylists();
  }

  /* ---------- editing and deleting songs ---------- */

  async function deleteSong(song) {
    const sure = window.confirm(
      `Delete "${song.title}"? It is also removed from playlists and likes, and its file is deleted.`
    );
    if (!sure) return;

    const res = await request(`/songs/${song.id}`, { method: "DELETE" });
    if (!res.ok) {
      showNotice(
        res.status === 403
          ? "You can only delete songs you uploaded."
          : "Could not delete the song."
      );
      return;
    }

    // If it was the song playing right now, stop the player
    if (currentSong && currentSong.id === song.id) {
      audioRef.current.pause();
      setCurrentSong(null);
      setCurrentTime(0);
      setDuration(0);
    }

    // forget the song in the queue and in the list that is playing
    setQueue((q) => q.filter((item) => item.song.id !== song.id));
    setContext((list) => list.filter((s) => s.id !== song.id));

    setReloadKey((k) => k + 1); // reload the list
    loadLikes();
    loadPlaylists(); // the song counts may have changed
  }

  function handleSongSaved(updated) {
    setEditingSong(null);
    // keep the player bar in step if the edited song is the one playing
    if (currentSong && currentSong.id === updated.id) setCurrentSong(updated);
    setReloadKey((k) => k + 1);
    loadLikes();
  }

  function handleLogout() {
    audioRef.current.pause();
    logout();
  }

  // ----- pieces used in the JSX below -----
  const progressPercent = duration ? (currentTime / duration) * 100 : 0;
  const sortSelect = (
    <select
      className="sort-select"
      value={sortBy}
      onChange={(e) => setSortBy(e.target.value)}
      title="Sort songs"
      aria-label="Sort songs"
    >
      {SORT_OPTIONS.map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );

  const sleepActive = sleepEndsAt !== null || sleepAfterSong;
  const sleepLabel = sleepAfterSong
    ? "End of song"
    : sleepEndsAt
    ? formatTime(Math.max(0, (sleepEndsAt - now) / 1000))
    : "";

  return (
    <>
      <div className="layout">
        {/* top bar with the menu button (only shown on small screens) */}
        <header className="topbar">
          <button
            className="icon-btn"
            onClick={() => setMenuOpen(true)}
            aria-label="Open the menu"
          >
            <MenuIcon size={22} />
          </button>
          <span className="topbar-title">{APP_NAME}</span>
        </header>

        {menuOpen && <div className="drawer-backdrop" onClick={() => setMenuOpen(false)} />}

        {/* ----- sidebar ----- */}
        <aside
          className={menuOpen ? "sidebar open" : "sidebar"}
          onClick={(e) => {
            // choosing a page closes the menu on small screens
            if (e.target.closest("button.nav-btn, button.lib-item")) setMenuOpen(false);
          }}
        >
          <h2 className="brand">{APP_NAME}</h2>

          <nav className="nav">
            <button
              className={view.type === "home" ? "nav-btn active" : "nav-btn"}
              onClick={() => setView({ type: "home" })}
            >
              <HomeIcon /> Home
            </button>
            <button
              className={view.type === "recent" ? "nav-btn active" : "nav-btn"}
              onClick={() => setView({ type: "recent" })}
            >
              <ClockIcon /> Recently played
            </button>
            <button
              className={view.type === "top" ? "nav-btn active" : "nav-btn"}
              onClick={() => setView({ type: "top" })}
            >
              <BarChartIcon /> Most played
            </button>
            <button
              className={view.type === "lyrics" ? "nav-btn active" : "nav-btn"}
              onClick={toggleLyrics}
            >
              <MicIcon /> Lyrics
            </button>
            <button
              className={view.type === "queue" ? "nav-btn active" : "nav-btn"}
              onClick={toggleQueue}
            >
              <QueueIcon /> Queue
            </button>
            <button
              className={view.type === "upload" ? "nav-btn active" : "nav-btn"}
              onClick={() => setView({ type: "upload" })}
            >
              <UploadIcon /> Upload
            </button>
            <button
              className={view.type === "settings" ? "nav-btn active" : "nav-btn"}
              onClick={() => setView({ type: "settings" })}
            >
              <SettingsIcon /> Settings
            </button>
          </nav>

          {/* ----- Your Library ----- */}
          <div className="library-head">
            <span className="library-title">
              <LibraryIcon /> Your Library
            </span>
            <button
              className="icon-btn"
              onClick={() => setShowNewPlaylist((open) => !open)}
              title="Create a playlist"
              aria-label="Create a playlist"
            >
              <PlusIcon />
            </button>
          </div>

          {showNewPlaylist && (
            <form className="new-playlist" onSubmit={createPlaylist}>
              <input
                type="text"
                placeholder="Playlist name..."
                value={newPlaylist}
                onChange={(e) => setNewPlaylist(e.target.value)}
                autoFocus
              />
              <button type="submit">Create</button>
            </form>
          )}

          <input
            className="library-filter"
            type="text"
            placeholder="Search in Your Library"
            value={libraryFilter}
            onChange={(e) => setLibraryFilter(e.target.value)}
          />

          <ul className="library-list">
            {showLikedInLibrary && (
              <li>
                <button
                  className={view.type === "liked" ? "lib-item active" : "lib-item"}
                  onClick={() => setView({ type: "liked" })}
                >
                  <div className="cover small" style={{ background: LIKED_GRADIENT }}>
                    <HeartIcon filled size={16} />
                  </div>
                  <div className="lib-text">
                    <div className="lib-name">Liked Songs</div>
                    <div className="lib-sub">Playlist • {plural(likedSongs.length, "song")}</div>
                  </div>
                </button>
              </li>
            )}

            {visiblePlaylists.map((p) => (
              <li key={p.id}>
                <button
                  className={
                    view.type === "playlist" && view.id === p.id
                      ? "lib-item active"
                      : "lib-item"
                  }
                  onClick={() => setView({ type: "playlist", id: p.id, name: p.name })}
                >
                  <Cover size="small" url={p.coverUrl} songs={p.songs || []} name={p.name} />
                  <div className="lib-text">
                    <div className="lib-name">{p.name}</div>
                    <div className="lib-sub">
                      Playlist • {plural(p.songs ? p.songs.length : 0, "song")}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="sidebar-footer">
            <span className="muted">{user.username}</span>
            {!LOCAL && (
              <button className="link" onClick={handleLogout}>
                Log out
              </button>
            )}
          </div>
        </aside>

        {/* ----- main area ----- */}
        <main className="main">
          {view.type === "settings" ? (
            <Settings
              user={user}
              saveUser={saveUser}
              settings={settings}
              updateSettings={updateSettings}
              onLogout={handleLogout}
            />
          ) : view.type === "upload" ? (
            <Upload onUploaded={() => setView({ type: "home" })} />
          ) : view.type === "lyrics" ? (
            <Lyrics
              song={currentSong}
              currentTime={currentTime}
              onSeek={seekTo}
              canEdit={currentSong !== null && currentSong.uploadedById === user.id}
              onEdit={() => setEditingSong(currentSong)}
            />
          ) : view.type === "queue" ? (
            <Queue
              currentSong={currentSong}
              queue={queue}
              onPlay={playFromQueue}
              onRemove={removeFromQueue}
              onClear={() => setQueue([])}
            />
          ) : (
            <>
              {isListView ? (
                <>
                  {/* the big header of a playlist page */}
                  <div
                    className="list-header"
                    style={{ "--hue": String(isLikedView ? 250 : hueFor(headerName)) }}
                  >
                    {view.type === "playlist" ? (
                      // click the cover to choose a picture for this playlist
                      <div
                        className="cover-edit"
                        onClick={() => coverInputRef.current.click()}
                        title="Change cover"
                      >
                        <Cover
                          size="big"
                          url={currentPlaylist ? currentPlaylist.coverUrl : null}
                          songs={baseSongs}
                          name={headerName}
                        />
                        <input
                          ref={coverInputRef}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          hidden
                          onChange={handleCoverChosen}
                        />
                      </div>
                    ) : (
                      <div
                        className="cover big"
                        style={{ background: isLikedView ? LIKED_GRADIENT : gradientFor(headerName) }}
                      >
                        {isLikedView ? (
                          <HeartIcon filled size={64} />
                        ) : view.type === "recent" ? (
                          <ClockIcon size={64} />
                        ) : view.type === "top" ? (
                          <BarChartIcon size={64} />
                        ) : (
                          <MusicIcon size={64} />
                        )}
                      </div>
                    )}
                    <div>
                      <div className="list-kind">{headerKind}</div>
                      <h1 className="list-title">{headerName}</h1>
                      <div className="list-meta">
                        {user.username} • {plural(shownSongs.length, "song")}
                        {shownSongs.length > 0 && `, ${formatTotal(totalSeconds)}`}
                      </div>
                    </div>
                  </div>

                  <div className="list-actions">
                    <button
                      className="big-play"
                      onClick={playAll}
                      disabled={shownSongs.length === 0}
                      aria-label={playingNow ? "Pause" : "Play"}
                    >
                      {playingNow ? <PauseIcon size={26} /> : <PlayIcon size={26} />}
                    </button>

                    {view.type === "playlist" && (
                      <button
                        className="icon-btn"
                        onClick={deleteCurrentPlaylist}
                        title="Delete this playlist"
                        aria-label="Delete this playlist"
                      >
                        <TrashIcon size={22} />
                      </button>
                    )}

                    {view.type === "playlist" && currentPlaylist && currentPlaylist.coverUrl && (
                      <button className="link" onClick={removePlaylistCover}>
                        Remove cover
                      </button>
                    )}

                    <div className="sort-wrap">{sortSelect}</div>
                  </div>
                </>
              ) : (
                <>
                  <h1>All songs</h1>
                  <div className="toolbar">
                    <input
                      className="search"
                      type="text"
                      placeholder="Search songs or artists..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    {sortSelect}
                  </div>
                </>
              )}

              {error && <p className="error">{error}</p>}
              {notice && <p className="notice">{notice}</p>}

              <ul className="song-list">
                {shownSongs.map((song, index) => (
                  <li
                    key={song.id}
                    className={
                      currentSong && currentSong.id === song.id ? "song active" : "song"
                    }
                    onClick={() => playFromList(song)}
                  >
                    <div className="song-num">{index + 1}</div>

                    <div className="song-info">
                      <Cover size="small" url={song.coverUrl} name={song.title} />
                      <div>
                        <div className="song-title">{song.title}</div>
                        <div className="song-artist">
                          {song.artist?.name}
                          {view.type === "top" && playsById[song.id]
                            ? ` • ${plural(playsById[song.id], "play")}`
                            : ""}
                        </div>
                      </div>
                    </div>

                    {/* clicks on these buttons should not start the song */}
                    <div className="song-actions" onClick={(e) => e.stopPropagation()}>
                      {/* only on Home, and only for songs you uploaded */}
                      {view.type === "home" && song.uploadedById === user.id && (
                        <span className="owner-actions">
                          <button
                            className="icon-btn"
                            onClick={() => setEditingSong(song)}
                            title="Edit song"
                            aria-label="Edit song"
                          >
                            <PencilIcon size={16} />
                          </button>
                          <button
                            className="icon-btn"
                            onClick={() => deleteSong(song)}
                            title="Delete song"
                            aria-label="Delete song"
                          >
                            <TrashIcon size={16} />
                          </button>
                        </span>
                      )}

                      <button
                        className={likedIds.has(song.id) ? "heart liked" : "heart"}
                        onClick={() => toggleLike(song)}
                        aria-label="Like or unlike"
                      >
                        <HeartIcon size={20} filled={likedIds.has(song.id)} />
                      </button>

                      {view.type === "playlist" && (
                        <button
                          className="icon-btn"
                          onClick={() => removeFromPlaylist(song)}
                          title="Remove from this playlist"
                          aria-label="Remove from this playlist"
                        >
                          <CloseIcon size={16} />
                        </button>
                      )}

                      <div className="row-menu-wrap">
                        <button
                          className="more-btn"
                          onClick={() => setOpenMenuId(openMenuId === song.id ? null : song.id)}
                          title="More options"
                          aria-label="More options"
                        >
                          <MoreIcon size={18} />
                        </button>
                        {openMenuId === song.id && (
                          <div className="row-menu" onMouseLeave={() => setOpenMenuId(null)}>
                            <button
                              onClick={() => {
                                playNextInQueue(song);
                                setOpenMenuId(null);
                              }}
                            >
                              Play next
                            </button>
                            <button
                              onClick={() => {
                                addToQueue(song);
                                setOpenMenuId(null);
                              }}
                            >
                              Add to queue
                            </button>
                            {playlists.length > 0 && (
                              <>
                                <div className="row-menu-title">Add to playlist</div>
                                {playlists.map((p) => (
                                  <button
                                    key={p.id}
                                    onClick={() => {
                                      addToPlaylist(p.id, song);
                                      setOpenMenuId(null);
                                    }}
                                  >
                                    {p.name}
                                  </button>
                                ))}
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      <span className="song-duration">
                        {formatTime(song.durationSeconds)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              {!error && shownSongs.length === 0 && (
                <p className="muted">
                  {view.type === "playlist"
                    ? "This playlist is empty. Use the ＋ button on any song in Home to add songs."
                    : view.type === "liked"
                    ? "Songs you like with the heart will show up here."
                    : view.type === "recent"
                    ? "Songs you listen to will show up here."
                    : view.type === "top"
                    ? "Your most played songs will show up here once you have listened for a while."
                    : "No songs found."}
                </p>
              )}
            </>
          )}
        </main>
      </div>

      {/* The hidden audio element that actually plays the sound */}
      <audio
        ref={audioRef}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={(e) => setDuration(e.target.duration)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={handleEnded}
        onError={() => {
          setIsPlaying(false);
          setPlayerError("Could not play this song. Check its audio link.");
        }}
      />

      {/* ----- player bar ----- */}
      <div className={playerOpen ? "player expanded" : "player"}>
        {/* thin progress line, shown when the player bar is small */}
        <div className="mini-progress">
          <div style={{ width: `${progressPercent}%` }} />
        </div>

        <button
          className="player-close"
          onClick={() => setPlayerOpen(false)}
          aria-label="Close the player"
        >
          <ChevronDownIcon size={26} />
        </button>

        {/* on a small screen, tapping the song opens the full-screen player */}
        <div
          className="player-info"
          onClick={() => {
            if (window.matchMedia("(max-width: 800px)").matches) setPlayerOpen(true);
          }}
        >
          <Cover
            size="medium"
            url={currentSong ? currentSong.coverUrl : null}
            name={currentSong ? currentSong.title : ""}
          />
          <div className="player-text">
            <div className="song-title">
              {currentSong ? currentSong.title : "Nothing playing"}
            </div>
            <div className="song-artist">
              {playerError
                ? playerError
                : currentSong
                ? currentSong.artist?.name
                : "Pick a song to start"}
            </div>
          </div>
          <span className="player-expand">
            <ChevronUpIcon size={18} />
          </span>
        </div>

        <div className="player-center">
          <div className="controls">
            <button
              className={settings.shuffle ? "ctrl on" : "ctrl"}
              onClick={toggleShuffle}
              title={settings.shuffle ? "Shuffle: on" : "Shuffle: off"}
              aria-label="Shuffle"
            >
              <ShuffleIcon size={18} />
            </button>
            <button className="ctrl" onClick={playPrevious} aria-label="Previous">
              <SkipBackIcon size={20} />
            </button>
            <button className="play" onClick={togglePlay} aria-label="Play or pause">
              {isPlaying ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
            </button>
            <button className="ctrl" onClick={playNext} aria-label="Next">
              <SkipForwardIcon size={20} />
            </button>
            <button
              className={settings.repeat !== "off" ? "ctrl on" : "ctrl"}
              onClick={cycleRepeat}
              title={
                settings.repeat === "off"
                  ? "Repeat: off"
                  : settings.repeat === "all"
                  ? "Repeat: all"
                  : "Repeat: this song"
              }
              aria-label="Repeat"
            >
              <RepeatIcon size={18} />
              {settings.repeat === "one" && <span className="repeat-badge">1</span>}
            </button>
          </div>
          <div className="progress">
            <span>{formatTime(currentTime)}</span>
            <input
              type="range"
              min="0"
              max={duration || 0}
              step="1"
              value={currentTime}
              onChange={seek}
            />
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="player-volume">
          <button
            className={view.type === "queue" ? "ctrl on" : "ctrl"}
            onClick={toggleQueue}
            title="Queue"
            aria-label="Queue"
          >
            <QueueIcon size={18} />
            {queue.length > 0 && <span className="queue-count">{queue.length}</span>}
          </button>
          <button
            className={view.type === "lyrics" ? "ctrl on" : "ctrl"}
            onClick={toggleLyrics}
            title="Lyrics"
            aria-label="Lyrics"
          >
            <MicIcon size={18} />
          </button>
          <div className="sleep-wrap" onMouseLeave={() => setSleepMenuOpen(false)}>
            <button
              className={sleepActive ? "ctrl on" : "ctrl"}
              onClick={() => setSleepMenuOpen((open) => !open)}
              title="Sleep timer"
              aria-label="Sleep timer"
            >
              <MoonIcon size={18} />
              {sleepActive && <span className="sleep-left">{sleepLabel}</span>}
            </button>
            {sleepMenuOpen && (
              <div className="sleep-menu">
                <div className="sleep-title">Sleep timer</div>
                {SLEEP_OPTIONS.map((minutes) => (
                  <button key={minutes} onClick={() => startSleepTimer(minutes)}>
                    {minutes} minutes
                  </button>
                ))}
                <button onClick={sleepAtEndOfSong}>End of this song</button>
                {sleepActive && <button onClick={cancelSleepTimer}>Turn off</button>}
              </div>
            )}
          </div>
          <VolumeIcon size={18} />
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.volume}
            onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
          />
        </div>
      </div>

      {editingSong && (
        <EditSongDialog
          song={editingSong}
          onClose={() => setEditingSong(null)}
          onSaved={handleSongSaved}
        />
      )}
    </>
  );
}
