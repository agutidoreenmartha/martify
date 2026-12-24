// A tiny "backend" that lives inside the phone's browser.
// It answers the same requests as the Spring Boot server (/songs, /playlists, /likes ...),
// but keeps everything on this phone, so the rest of the app does not need to change.

import { idbStorage } from "./idbStorage.js";

const USER = { id: 1, username: "Me", email: "" };
const MAX_LYRICS = 20000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const LIST_SIZE = 30;

const AUDIO_TYPES = {
  mp3: "audio/mpeg",
  mpeg: "audio/mpeg",
  mpg: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  aac: "audio/aac",
  flac: "audio/flac",
};
const IMAGE_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

const ok = (data, status = 200) => ({ ok: true, status, data });
const noContent = () => ok(null, 204);
const fail = (status) => ({ ok: false, status, data: null });

function extensionOf(name) {
  const text = String(name || "");
  const dot = text.lastIndexOf(".");
  return dot < 0 ? "" : text.slice(dot + 1).toLowerCase();
}

const isBlob = (value) => typeof Blob !== "undefined" && value instanceof Blob;

// A number for an artist name (the app only needs it to exist)
function artistIdFor(name) {
  let hash = 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) % 1000000;
  return hash + 1;
}

export function createLocalApi(storage) {
  // Links to the songs and pictures kept on the phone. One link per file, made once.
  const links = new Map();

  function linkFor(key, revision, blob) {
    const known = links.get(key);
    if (known && known.revision === revision) return known.url;
    if (known) URL.revokeObjectURL(known.url);
    const url = URL.createObjectURL(blob);
    links.set(key, { revision, url });
    return url;
  }

  function forgetLink(key) {
    const known = links.get(key);
    if (known) {
      URL.revokeObjectURL(known.url);
      links.delete(key);
    }
  }

  // ---- turn stored records into what the app expects from the server ----

  function toSong(record) {
    return {
      id: record.id,
      title: record.title,
      durationSeconds: record.durationSeconds,
      audioUrl: linkFor(`a${record.id}`, 1, record.audio),
      coverUrl: record.cover ? linkFor(`c${record.id}`, record.coverRev || 1, record.cover) : null,
      lyrics: record.lyrics || null,
      artist: { id: artistIdFor(record.artistName), name: record.artistName },
      uploadedById: USER.id,
      createdAt: record.createdAt,
    };
  }

  async function songsByIds(ids) {
    const result = [];
    for (const id of ids) {
      const record = await storage.get("songs", id);
      if (record) result.push(toSong(record));
    }
    return result;
  }

  async function toPlaylist(record) {
    return {
      id: record.id,
      name: record.name,
      isPublic: false,
      coverUrl: record.cover ? linkFor(`p${record.id}`, record.coverRev || 1, record.cover) : null,
      user: USER,
      songs: await songsByIds(record.songIds),
      createdAt: record.createdAt,
    };
  }

  // ---- songs ----

  async function uploadSong(form) {
    if (!(form instanceof FormData)) return fail(400);

    const title = String(form.get("title") || "").trim();
    const artistName = String(form.get("artistName") || "").trim();
    const duration = Number(form.get("durationSeconds"));
    const lyrics = String(form.get("lyrics") || "").trim();
    const file = form.get("file");
    const cover = form.get("cover");

    if (!title || !artistName || !(duration > 0) || !isBlob(file) || file.size === 0) return fail(400);
    const audioType = AUDIO_TYPES[extensionOf(file.name)];
    if (!audioType || lyrics.length > MAX_LYRICS) return fail(400);

    const hasCover = isBlob(cover) && cover.size > 0;
    const imageType = hasCover ? IMAGE_TYPES[extensionOf(cover.name)] : null;
    if (hasCover && (cover.size > MAX_IMAGE_BYTES || !imageType)) return fail(400);

    const record = {
      title,
      artistName,
      durationSeconds: Math.round(duration),
      lyrics: lyrics || null,
      audio: new Blob([file], { type: audioType }),
      cover: hasCover ? new Blob([cover], { type: imageType }) : null,
      coverRev: hasCover ? 1 : 0,
      createdAt: new Date().toISOString(),
    };
    const id = await storage.add("songs", record);
    return ok(toSong({ ...record, id }), 201);
  }

  async function updateSong(id, body) {
    const record = await storage.get("songs", id);
    if (!record) return fail(404);

    const title = String((body && body.title) || "").trim();
    const artistName = String((body && body.artistName) || "").trim();
    const lyrics = String((body && body.lyrics) || "").trim();
    if (!title || !artistName || lyrics.length > MAX_LYRICS) return fail(400);

    record.title = title;
    record.artistName = artistName;
    record.lyrics = lyrics || null;
    await storage.put("songs", record);
    return ok(toSong(record));
  }

  async function deleteSong(id) {
    const record = await storage.get("songs", id);
    if (!record) return fail(404);

    // take it out of every playlist, and forget its likes and plays
    for (const playlist of await storage.getAll("playlists")) {
      if (playlist.songIds.includes(id)) {
        playlist.songIds = playlist.songIds.filter((songId) => songId !== id);
        await storage.put("playlists", playlist);
      }
    }
    await storage.remove("likes", id);
    for (const play of await storage.getAll("plays")) {
      if (play.songId === id) await storage.remove("plays", play.id);
    }

    await storage.remove("songs", id);
    forgetLink(`a${id}`);
    forgetLink(`c${id}`);
    return noContent();
  }

  // ---- cover pictures (songs and playlists) ----

  function readCover(form) {
    const cover = form instanceof FormData ? form.get("cover") : null;
    if (!isBlob(cover) || cover.size === 0) return { problem: 400 };
    const type = IMAGE_TYPES[extensionOf(cover.name)];
    if (!type) return { problem: 400 };
    if (cover.size > MAX_IMAGE_BYTES) return { problem: 413 };
    return { blob: new Blob([cover], { type }) };
  }

  async function setSongCover(id, form) {
    const record = await storage.get("songs", id);
    if (!record) return fail(404);
    const { blob, problem } = readCover(form);
    if (problem) return fail(problem);

    record.cover = blob;
    record.coverRev = (record.coverRev || 0) + 1;
    await storage.put("songs", record);
    return ok(toSong(record));
  }

  async function removeSongCover(id) {
    const record = await storage.get("songs", id);
    if (!record) return fail(404);
    record.cover = null;
    await storage.put("songs", record);
    forgetLink(`c${id}`);
    return ok(toSong(record));
  }

  async function setPlaylistCover(id, form) {
    const record = await storage.get("playlists", id);
    if (!record) return fail(404);
    const { blob, problem } = readCover(form);
    if (problem) return fail(problem);

    record.cover = blob;
    record.coverRev = (record.coverRev || 0) + 1;
    await storage.put("playlists", record);
    return ok(await toPlaylist(record));
  }

  async function removePlaylistCover(id) {
    const record = await storage.get("playlists", id);
    if (!record) return fail(404);
    record.cover = null;
    await storage.put("playlists", record);
    forgetLink(`p${id}`);
    return ok(await toPlaylist(record));
  }

  // ---- playlists ----

  async function createPlaylist(body) {
    const name = String((body && body.name) || "").trim();
    if (!name) return fail(400);
    const record = {
      name,
      songIds: [],
      cover: null,
      coverRev: 0,
      createdAt: new Date().toISOString(),
    };
    const id = await storage.add("playlists", record);
    return ok(await toPlaylist({ ...record, id }), 201);
  }

  async function deletePlaylist(id) {
    const record = await storage.get("playlists", id);
    if (!record) return fail(404);
    await storage.remove("playlists", id);
    forgetLink(`p${id}`);
    return noContent();
  }

  async function addToPlaylist(playlistId, songId) {
    const playlist = await storage.get("playlists", playlistId);
    const song = await storage.get("songs", songId);
    if (!playlist || !song) return fail(404);
    if (!playlist.songIds.includes(songId)) {
      playlist.songIds.push(songId);
      await storage.put("playlists", playlist);
    }
    return noContent();
  }

  async function removeFromPlaylist(playlistId, songId) {
    const playlist = await storage.get("playlists", playlistId);
    const song = await storage.get("songs", songId);
    if (!playlist || !song) return fail(404);
    playlist.songIds = playlist.songIds.filter((id) => id !== songId);
    await storage.put("playlists", playlist);
    return noContent();
  }

  // ---- likes ----

  async function likedSongs() {
    const likes = await storage.getAll("likes");
    likes.sort((a, b) => a.likedAt - b.likedAt);
    return songsByIds(likes.map((like) => like.songId));
  }

  async function likeSong(songId) {
    const song = await storage.get("songs", songId);
    if (!song) return fail(404);
    const already = await storage.get("likes", songId);
    if (!already) await storage.put("likes", { songId, likedAt: Date.now() });
    return noContent();
  }

  async function unlikeSong(songId) {
    const already = await storage.get("likes", songId);
    if (!already) return fail(404);
    await storage.remove("likes", songId);
    return noContent();
  }

  // ---- listening history ----

  async function recordPlay(songId) {
    const song = await storage.get("songs", songId);
    if (!song) return fail(404);
    await storage.add("plays", { songId, playedAt: Date.now() });
    return noContent();
  }

  // for each song: how many times it was played, and when last
  async function playStats() {
    const stats = new Map();
    for (const play of await storage.getAll("plays")) {
      const entry = stats.get(play.songId) || { count: 0, last: 0 };
      entry.count += 1;
      entry.last = Math.max(entry.last, play.playedAt);
      stats.set(play.songId, entry);
    }
    return stats;
  }

  async function recentSongs() {
    const ranked = [...(await playStats()).entries()]
      .sort((a, b) => b[1].last - a[1].last)
      .slice(0, LIST_SIZE);
    return songsByIds(ranked.map(([songId]) => songId));
  }

  async function topSongs() {
    const ranked = [...(await playStats()).entries()]
      .sort((a, b) => b[1].count - a[1].count || b[1].last - a[1].last)
      .slice(0, LIST_SIZE);
    const result = [];
    for (const [songId, entry] of ranked) {
      const record = await storage.get("songs", songId);
      if (record) result.push({ song: toSong(record), plays: entry.count });
    }
    return result;
  }

  // ---- finding the right action for a request ----

  async function route(method, fullPath, body) {
    const [path, query = ""] = fullPath.split("?");
    const params = new URLSearchParams(query);
    let m;

    if (path === "/songs" && method === "GET") {
      const search = (params.get("search") || "").trim().toLowerCase();
      let records = await storage.getAll("songs");
      if (search) {
        records = records.filter(
          (r) => r.title.toLowerCase().includes(search) || r.artistName.toLowerCase().includes(search)
        );
      }
      return ok(records.map(toSong));
    }
    if (path === "/songs/upload" && method === "POST") return uploadSong(body);

    if ((m = path.match(/^\/songs\/(\d+)$/))) {
      const id = Number(m[1]);
      if (method === "GET") {
        const record = await storage.get("songs", id);
        return record ? ok(toSong(record)) : fail(404);
      }
      if (method === "PUT") return updateSong(id, body);
      if (method === "DELETE") return deleteSong(id);
    }

    if ((m = path.match(/^\/songs\/(\d+)\/cover$/))) {
      const id = Number(m[1]);
      if (method === "POST") return setSongCover(id, body);
      if (method === "DELETE") return removeSongCover(id);
    }

    if (path === "/playlists") {
      if (method === "GET") {
        const records = await storage.getAll("playlists");
        const playlists = [];
        for (const record of records) playlists.push(await toPlaylist(record));
        return ok(playlists);
      }
      if (method === "POST") return createPlaylist(body);
    }

    if ((m = path.match(/^\/playlists\/(\d+)$/)) && method === "DELETE") {
      return deletePlaylist(Number(m[1]));
    }

    if ((m = path.match(/^\/playlists\/(\d+)\/cover$/))) {
      const id = Number(m[1]);
      if (method === "POST") return setPlaylistCover(id, body);
      if (method === "DELETE") return removePlaylistCover(id);
    }

    if ((m = path.match(/^\/playlists\/(\d+)\/songs$/)) && method === "GET") {
      const playlist = await storage.get("playlists", Number(m[1]));
      return playlist ? ok(await songsByIds(playlist.songIds)) : fail(404);
    }

    if ((m = path.match(/^\/playlists\/(\d+)\/songs\/(\d+)$/))) {
      const playlistId = Number(m[1]);
      const songId = Number(m[2]);
      if (method === "POST") return addToPlaylist(playlistId, songId);
      if (method === "DELETE") return removeFromPlaylist(playlistId, songId);
    }

    if ((m = path.match(/^\/users\/\d+\/likes$/)) && method === "GET") return ok(await likedSongs());

    if ((m = path.match(/^\/users\/\d+\/likes\/(\d+)$/))) {
      const songId = Number(m[1]);
      if (method === "POST") return likeSong(songId);
      if (method === "DELETE") return unlikeSong(songId);
    }

    if ((m = path.match(/^\/users\/\d+\/plays\/(\d+)$/)) && method === "POST") {
      return recordPlay(Number(m[1]));
    }
    if (/^\/users\/\d+\/recent$/.test(path) && method === "GET") return ok(await recentSongs());
    if (/^\/users\/\d+\/top$/.test(path) && method === "GET") return ok(await topSongs());

    return fail(404);
  }

  // Same shape as the real request(): it always gives back { ok, status, data }
  async function request(path, { method = "GET", body } = {}) {
    try {
      return await route(method, path, body);
    } catch (error) {
      console.error("Problem with the storage on this phone:", error);
      return fail(500);
    }
  }

  // Deletes everything kept on this phone
  async function eraseAll() {
    await storage.clear();
    for (const { url } of links.values()) URL.revokeObjectURL(url);
    links.clear();
  }

  return { request, eraseAll };
}

// ---- the one used in the app ----

const api = createLocalApi(idbStorage);

export const localRequest = (path, options) => api.request(path, options);
export const eraseAll = () => api.eraseAll();

// Asks the browser not to delete the songs when the phone runs low on space
export function requestPersistentStorage() {
  if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }
}
