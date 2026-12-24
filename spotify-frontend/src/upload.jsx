import { useState } from "react";
import { request, BACKEND_DOWN } from "./api";
import { prepareCover } from "./imageTools";

// 185 seconds -> "3:05"
function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

// "My Song_01.mp3" -> "My Song 01"
function titleFromFileName(name) {
  return name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim();
}

// Reads the length of an audio file in the browser (0 if it cannot be read)
function readDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    audio.src = url;
  });
}

export default function Upload({ onUploaded }) {
  const [files, setFiles] = useState([]);         // the audio files you chose
  const [durations, setDurations] = useState([]); // their lengths in seconds
  const [title, setTitle] = useState("");
  const [artistName, setArtistName] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [cover, setCover] = useState(null);       // the cover picture, if chosen
  const [coverPreview, setCoverPreview] = useState("");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);

  // one song: you fill in the details. Many songs: titles come from the file names.
  const many = files.length > 1;

  async function handleFiles(e) {
    const chosen = Array.from(e.target.files);
    setMessage("");
    setFiles(chosen);
    setDurations([]);
    if (chosen.length === 0) return;

    // Suggest a title from the file name, for example "my-song.mp3" -> "my-song"
    if (chosen.length === 1 && !title) setTitle(titleFromFileName(chosen[0].name));

    // Read every song's length from the file itself
    const lengths = [];
    for (const file of chosen) lengths.push(await readDuration(file));
    setDurations(lengths);

    const unreadable = chosen.filter((file, i) => lengths[i] === 0).length;
    if (unreadable > 0) {
      setMessage(
        unreadable === 1 && chosen.length === 1
          ? "Could not read this audio file."
          : `${unreadable} of the files could not be read and will be skipped.`
      );
    }
  }

  async function handleCover(e) {
    const input = e.target;
    const chosen = input.files[0];
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCover(null);
    setCoverPreview("");
    if (!chosen) return;

    // shrink it and make it a plain JPEG, or find out that it cannot be read
    const prepared = await prepareCover(chosen);
    if (!prepared) {
      input.value = "";
      setMessage("This picture cannot be read. Try a different JPG or PNG picture.");
      return;
    }
    setMessage("");
    setCover(prepared);
    setCoverPreview(URL.createObjectURL(prepared));
  }

  async function uploadOne() {
    const form = new FormData();
    form.append("title", title);
    form.append("artistName", artistName);
    form.append("durationSeconds", String(durations[0]));
    if (lyrics.trim()) form.append("lyrics", lyrics);
    if (cover) form.append("cover", cover);
    form.append("file", files[0]);

    const res = await request("/songs/upload", { method: "POST", body: form });
    setBusy(false);

    if (res.ok) {
      onUploaded(); // goes back to the song list
    } else if (res.status === 413) {
      setMessage("That file is too big. The limit is 50 MB.");
    } else if (res.status === 400) {
      setMessage(
        "Check the title, the artist, the file type (mp3, mpeg, m4a, wav, ogg, aac, flac) and that the cover is a JPG, PNG or WEBP under 5 MB."
      );
    } else {
      setMessage(res.status === 0 ? BACKEND_DOWN : "Could not upload the song.");
    }
  }

  async function uploadMany() {
    const failed = [];

    for (let i = 0; i < files.length; i++) {
      setProgress(`Adding song ${i + 1} of ${files.length}...`);

      if (!durations[i]) {
        failed.push(files[i].name);
        continue;
      }

      const form = new FormData();
      form.append("title", titleFromFileName(files[i].name) || files[i].name);
      form.append("artistName", artistName);
      form.append("durationSeconds", String(durations[i]));
      form.append("file", files[i]);

      const res = await request("/songs/upload", { method: "POST", body: form });
      if (!res.ok) {
        failed.push(files[i].name);
        if (res.status === 0) break; // the server cannot be reached, so stop
      }
    }

    setBusy(false);
    setProgress("");

    if (failed.length === 0) {
      onUploaded();
    } else {
      setMessage(
        `${files.length - failed.length} songs were added. These could not be added: ${failed.join(", ")}`
      );
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (files.length === 0 || durations.length !== files.length) {
      setMessage("Choose your audio files first, and wait a moment for their lengths to be read.");
      return;
    }
    if (!many && !durations[0]) {
      setMessage("Could not read this audio file.");
      return;
    }

    setBusy(true);
    setMessage("");
    if (many) {
      await uploadMany();
    } else {
      await uploadOne();
    }
  }

  return (
    <div>
      <h1>{many ? "Upload songs" : "Upload a song"}</h1>

      <section className="card">
        <form onSubmit={handleSubmit}>
          <label>Audio files (choose one or many)</label>
          <input
            type="file"
            multiple
            accept=".mp3,.mpeg,.mpg,.m4a,.wav,.ogg,.aac,.flac,audio/*"
            onChange={handleFiles}
          />

          {files.length === 1 && durations[0] > 0 && (
            <p className="muted">Length: {formatTime(durations[0])}</p>
          )}

          {many && (
            <>
              <p className="muted">
                {files.length} songs chosen. Each title comes from its file name, and you can
                edit songs later.
              </p>
              <ul className="upload-list">
                {files.slice(0, 8).map((file, i) => (
                  <li key={file.name + i}>
                    {titleFromFileName(file.name)}
                    {durations[i] > 0 && ` (${formatTime(durations[i])})`}
                  </li>
                ))}
                {files.length > 8 && <li>and {files.length - 8} more...</li>}
              </ul>
            </>
          )}

          {!many && (
            <>
              <label>Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </>
          )}

          <label>{many ? "Artist (for all these songs)" : "Artist"}</label>
          <input
            type="text"
            value={artistName}
            onChange={(e) => setArtistName(e.target.value)}
            required
          />

          {!many && (
            <>
              <label>Cover picture (optional)</label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleCover}
              />
              {coverPreview && <img className="cover-preview" src={coverPreview} alt="" />}

              <label>Lyrics (optional)</label>
              <textarea
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                placeholder={"Type or paste the lyrics here.\n\nFor synced lyrics, start each line with a time:\n[00:12.50] Your first line here"}
              />
            </>
          )}

          <button className="primary" type="submit" disabled={busy}>
            {busy ? progress || "Uploading..." : many ? "Upload all" : "Upload"}
          </button>
          {message && <p className="error">{message}</p>}
        </form>
      </section>
    </div>
  );
}
