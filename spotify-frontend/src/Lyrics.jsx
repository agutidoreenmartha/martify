import { useEffect, useMemo, useRef } from "react";
import Cover from "./Cover";

// Turns the lyrics text into a list of lines.
// If any line starts with a time like [01:23.45], the lyrics are "synced".
function parseLyrics(text) {
  const stamp = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const synced = [];
  const plain = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();

    // skip info tags such as [ar:Artist] or [ti:Title]
    if (/^\[[a-z]+:[^\]]*\]$/i.test(line)) continue;

    const times = [...line.matchAll(stamp)];
    const words = line.replace(stamp, "").trim();

    if (times.length === 0) {
      plain.push(line);
      continue;
    }

    // one line can carry several times, for example a repeated chorus
    for (const t of times) {
      const fraction = t[3] ? Number(`0.${t[3]}`) : 0;
      synced.push({ time: Number(t[1]) * 60 + Number(t[2]) + fraction, text: words });
    }
  }

  if (synced.length > 0) {
    synced.sort((a, b) => a.time - b.time);
    return { synced: true, lines: synced };
  }
  return { synced: false, lines: plain.map((text) => ({ text })) };
}

export default function Lyrics({ song, currentTime, onSeek, canEdit, onEdit }) {
  const parsed = useMemo(
    () => (song && song.lyrics ? parseLyrics(song.lyrics) : null),
    [song]
  );
  const lineRefs = useRef([]);

  // Which synced line is being sung right now (the last one whose time has passed)
  let active = -1;
  if (parsed && parsed.synced) {
    for (let i = 0; i < parsed.lines.length; i++) {
      if (parsed.lines[i].time <= currentTime + 0.2) active = i;
      else break;
    }
  }

  // Keep the current line in the middle of the screen
  useEffect(() => {
    if (active >= 0 && lineRefs.current[active]) {
      lineRefs.current[active].scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [active]);

  if (!song) {
    return (
      <div>
        <h1>Lyrics</h1>
        <p className="muted">Play a song to see its lyrics here.</p>
      </div>
    );
  }

  const hasLines = parsed && parsed.lines.some((line) => line.text || line.time !== undefined);

  return (
    <div className="lyrics-page">
      <div className="lyrics-head lyrics-head-row">
        <Cover size="large" url={song.coverUrl} name={song.title} />
        <div>
          <h1>{song.title}</h1>
          <div className="muted">
            {song.artist ? song.artist.name : ""}
            {parsed && parsed.synced && " • Synced lyrics"}
          </div>
          {canEdit && (
            <button className="link" onClick={onEdit}>
              {song.lyrics ? "Edit lyrics" : "Add lyrics"}
            </button>
          )}
        </div>
      </div>

      {!hasLines ? (
        <p className="muted">
          No lyrics for this song yet.
          {canEdit ? " Use Add lyrics above to type or paste them in." : ""}
        </p>
      ) : (
        <div className="lyrics-body">
          {parsed.lines.map((line, i) => {
            if (parsed.synced) {
              const className =
                i === active ? "lyric-line active" : i < active ? "lyric-line past" : "lyric-line";
              return (
                <div
                  key={i}
                  ref={(el) => {
                    lineRefs.current[i] = el;
                  }}
                  className={className}
                  onClick={() => onSeek(line.time)}
                >
                  {line.text || "♪"}
                </div>
              );
            }
            // plain lyrics: a blank line becomes a gap between verses
            return line.text ? (
              <div key={i} className="lyric-line plain">
                {line.text}
              </div>
            ) : (
              <div key={i} className="lyric-gap" />
            );
          })}
        </div>
      )}
    </div>
  );
}
