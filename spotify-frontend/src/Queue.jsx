import { CloseIcon } from "./Icons";

// 185 seconds -> "3:05"
function formatTime(totalSeconds) {
  const whole = Math.floor(totalSeconds);
  const minutes = Math.floor(whole / 60);
  const seconds = String(whole % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

// The queue page: what is playing now and the songs waiting to play next
export default function Queue({ currentSong, queue, onPlay, onRemove, onClear }) {
  return (
    <div>
      <h1>Queue</h1>

      <h2 className="queue-heading">Now playing</h2>
      {currentSong ? (
        <ul className="song-list">
          <li className="song active">
            <div className="song-num">♪</div>
            <div>
              <div className="song-title">{currentSong.title}</div>
              <div className="song-artist">{currentSong.artist ? currentSong.artist.name : ""}</div>
            </div>
            <div className="song-actions">
              <span className="song-duration">{formatTime(currentSong.durationSeconds)}</span>
            </div>
          </li>
        </ul>
      ) : (
        <p className="muted">Nothing is playing.</p>
      )}

      <div className="queue-head-row">
        <h2 className="queue-heading">Next in queue</h2>
        {queue.length > 0 && (
          <button className="link" onClick={onClear}>
            Clear queue
          </button>
        )}
      </div>

      {queue.length === 0 ? (
        <p className="muted">
          Your queue is empty. Use the ⋯ menu on any song and choose Play next or Add to queue.
        </p>
      ) : (
        <ul className="song-list">
          {queue.map((item, index) => (
            <li key={item.key} className="song" onClick={() => onPlay(item)}>
              <div className="song-num">{index + 1}</div>
              <div>
                <div className="song-title">{item.song.title}</div>
                <div className="song-artist">{item.song.artist ? item.song.artist.name : ""}</div>
              </div>
              {/* clicks on the buttons must not start the song */}
              <div className="song-actions" onClick={(e) => e.stopPropagation()}>
                <span className="song-duration">{formatTime(item.song.durationSeconds)}</span>
                <button
                  className="icon-btn"
                  onClick={() => onRemove(item.key)}
                  title="Remove from the queue"
                  aria-label="Remove from the queue"
                >
                  <CloseIcon size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="muted queue-note">
        When the queue is empty, playback carries on with the list you started from.
      </p>
    </div>
  );
}
