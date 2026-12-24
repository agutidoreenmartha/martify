import { useEffect, useState } from "react";
import { request, BACKEND_DOWN, LOCAL } from "./api";
import { eraseAll } from "./localApi";

// 1536000000 -> "1.4 GB"
function formatSize(bytes) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  return `${Math.round(bytes / 1e6)} MB`;
}

// The phone edition: where the data is, and a button to erase it
function LocalDataCard() {
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(({ usage, quota }) => {
        setInfo(`${formatSize(usage)} used, of about ${formatSize(quota)} available`);
      });
    }
  }, []);

  async function erase() {
    const sure = window.confirm(
      "Delete ALL songs, playlists, likes and history stored on this phone? This cannot be undone."
    );
    if (!sure) return;
    await eraseAll();
    window.location.reload();
  }

  return (
    <section className="card danger">
      <h2>Your data</h2>
      <p className="muted">
        Everything is kept on this phone, in this browser. Nothing is sent anywhere.
        If you clear this browser's site data, your songs are deleted too.
      </p>
      {info && <p className="muted">{info}</p>}
      <button className="danger-btn" onClick={erase}>Delete all my data</button>
    </section>
  );
}

export default function Settings({ user, saveUser, settings, updateSettings, onLogout }) {
  // ----- profile -----
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [profileMsg, setProfileMsg] = useState("");

  // ----- password -----
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState("");

  // ----- delete account -----
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteMsg, setDeleteMsg] = useState("");

  async function saveProfile(e) {
    e.preventDefault();
    const res = await request(`/users/${user.id}/profile`, {
      method: "PUT",
      body: { username, email },
    });
    if (res.ok) {
      saveUser(res.data); // updates the logged-in user everywhere
      setProfileMsg("Saved.");
    } else if (res.status === 409) {
      setProfileMsg("That username or email is already taken.");
    } else if (res.status === 400) {
      setProfileMsg("Username and email cannot be empty.");
    } else {
      setProfileMsg(res.status === 0 ? BACKEND_DOWN : "Could not save.");
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    const res = await request(`/users/${user.id}/password`, {
      method: "PUT",
      body: { currentPassword, newPassword },
    });
    if (res.ok) {
      setPasswordMsg("Password changed.");
      setCurrentPassword("");
      setNewPassword("");
    } else if (res.status === 403) {
      setPasswordMsg("Your current password is wrong.");
    } else if (res.status === 400) {
      setPasswordMsg("The new password must be at least 8 characters.");
    } else {
      setPasswordMsg(res.status === 0 ? BACKEND_DOWN : "Could not change the password.");
    }
  }

  async function deleteAccount(e) {
    e.preventDefault();
    const sure = window.confirm(
      "This permanently deletes your account, playlists and likes. Continue?"
    );
    if (!sure) return;

    const res = await request(`/users/${user.id}`, {
      method: "DELETE",
      body: { password: deletePassword },
    });
    if (res.ok) {
      onLogout();
    } else if (res.status === 403) {
      setDeleteMsg("Wrong password.");
    } else {
      setDeleteMsg(res.status === 0 ? BACKEND_DOWN : "Could not delete the account.");
    }
  }

  return (
    <div>
      <h1>Settings</h1>

      {!LOCAL && (
        <>
      <section className="card">
        <h2>Account</h2>
        <form onSubmit={saveProfile}>
          <label>Username</label>
          <input value={username} onChange={(e) => setUsername(e.target.value)} />
          <label>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="primary" type="submit">Save changes</button>
          {profileMsg && <p className="msg">{profileMsg}</p>}
        </form>
      </section>

      <section className="card">
        <h2>Change password</h2>
        <form onSubmit={changePassword}>
          <label>Current password</label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <label>New password (at least 8 characters)</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <button className="primary" type="submit">Change password</button>
          {passwordMsg && <p className="msg">{passwordMsg}</p>}
        </form>
      </section>

        </>
      )}

      <section className="card">
        <h2>Appearance</h2>
        <label>Theme</label>
        <select
          value={settings.theme}
          onChange={(e) => updateSettings({ theme: e.target.value })}
        >
          <option value="dark">Dark</option>
          <option value="light">Light</option>
        </select>
      </section>

      <section className="card">
        <h2>Playback</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.autoplay}
            onChange={(e) => updateSettings({ autoplay: e.target.checked })}
          />
          Play the next song automatically
        </label>
        <label>Volume</label>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.volume}
          onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
        />
        <label>Playback speed</label>
        <select
          value={settings.speed}
          onChange={(e) => updateSettings({ speed: Number(e.target.value) })}
        >
          {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((speed) => (
            <option key={speed} value={speed}>
              {speed === 1 ? "Normal (1x)" : `${speed}x`}
            </option>
          ))}
        </select>
      </section>

      <section className="card">
        <h2>Keyboard shortcuts</h2>
        <ul className="shortcuts">
          <li><kbd>Space</kbd> Play or pause</li>
          <li><kbd>←</kbd> <kbd>→</kbd> Back or forward 5 seconds</li>
          <li><kbd>N</kbd> Next song</li>
          <li><kbd>P</kbd> Previous song</li>
          <li><kbd>S</kbd> Shuffle on or off</li>
          <li><kbd>R</kbd> Repeat: off, all, one</li>
          <li><kbd>L</kbd> Lyrics page</li>
          <li><kbd>Q</kbd> Queue page</li>
        </ul>
      </section>

      {!LOCAL && (
      <section className="card danger">
        <h2>Delete account</h2>
        <p className="muted">
          This removes your account, playlists and liked songs for good.
        </p>
        <form onSubmit={deleteAccount}>
          <label>Confirm with your password</label>
          <input
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            required
          />
          <button className="danger-btn" type="submit">Delete my account</button>
          {deleteMsg && <p className="msg">{deleteMsg}</p>}
        </form>
      </section>
      )}

      {LOCAL && <LocalDataCard />}
    </div>
  );
}
