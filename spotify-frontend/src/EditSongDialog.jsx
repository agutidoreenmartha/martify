import { useState } from "react";
import { request, BACKEND_DOWN } from "./api";
import Cover from "./Cover";
import { prepareCover } from "./imageTools";

// A small pop-up for changing a song's title, artist, lyrics and cover
export default function EditSongDialog({ song, onClose, onSaved }) {
  const [title, setTitle] = useState(song.title);
  const [artistName, setArtistName] = useState(song.artist ? song.artist.name : "");
  const [lyrics, setLyrics] = useState(song.lyrics || "");
  const [coverFile, setCoverFile] = useState(null);   // a new picture chosen now
  const [coverPreview, setCoverPreview] = useState(""); // a preview of that picture
  const [removeCover, setRemoveCover] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleCoverChosen(e) {
    const input = e.target;
    const chosen = input.files[0];
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(null);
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
    setCoverFile(prepared);
    setCoverPreview(URL.createObjectURL(prepared));
    setRemoveCover(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");

    // 1. the title, artist and lyrics
    const res = await request(`/songs/${song.id}`, {
      method: "PUT",
      body: { title, artistName, lyrics },
    });
    if (!res.ok) {
      setBusy(false);
      if (res.status === 400) {
        setMessage("Check the title and artist. Lyrics can be up to 20,000 characters.");
      } else if (res.status === 403) {
        setMessage("You can only edit songs you uploaded.");
      } else {
        setMessage(res.status === 0 ? BACKEND_DOWN : "Could not save the changes.");
      }
      return;
    }
    let saved = res.data;

    // 2. take the cover away, if asked
    if (removeCover && song.coverUrl) {
      const removed = await request(`/songs/${song.id}/cover`, { method: "DELETE" });
      if (removed.ok) saved = removed.data;
    }

    // 3. save a new cover, if one was chosen
    if (coverFile) {
      const form = new FormData();
      form.append("cover", coverFile);
      const uploaded = await request(`/songs/${song.id}/cover`, { method: "POST", body: form });
      if (!uploaded.ok) {
        setBusy(false);
        setMessage(
          uploaded.status === 413 || uploaded.status === 400
            ? "Your changes were saved, but the cover must be a JPG, PNG or WEBP under 5 MB."
            : "Your changes were saved, but the cover could not be uploaded."
        );
        return;
      }
      saved = uploaded.data;
    }

    setBusy(false);
    onSaved(saved); // the updated song
  }

  return (
    // clicking the dark background closes the pop-up
    <div className="dialog-backdrop" onClick={onClose}>
      {/* clicks inside the box must not close it */}
      <form
        className="dialog card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h2>Edit song</h2>

        <label>Cover</label>
        <div className="cover-row">
          {coverPreview ? (
            <img className="cover-preview" src={coverPreview} alt="" />
          ) : (
            <Cover size="large" url={removeCover ? null : song.coverUrl} name={title} />
          )}
          <div className="cover-controls">
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleCoverChosen}
            />
            {song.coverUrl && !removeCover && !coverFile && (
              <button type="button" className="link" onClick={() => setRemoveCover(true)}>
                Remove cover
              </button>
            )}
          </div>
        </div>

        <label>Title</label>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />

        <label>Artist</label>
        <input
          type="text"
          value={artistName}
          onChange={(e) => setArtistName(e.target.value)}
          required
        />

        <label>Lyrics (optional)</label>
        <textarea
          value={lyrics}
          onChange={(e) => setLyrics(e.target.value)}
          placeholder={"Type or paste the lyrics here.\n\nFor synced lyrics, start each line with a time:\n[00:12.50] Your first line here"}
        />

        {message && <p className="error">{message}</p>}

        <div className="dialog-buttons">
          <button type="button" className="link" onClick={onClose}>Cancel</button>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
