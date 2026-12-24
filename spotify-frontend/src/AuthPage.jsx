import { useState } from "react";
import { request, BACKEND_DOWN } from "./api";
import { APP_NAME } from "./Config";

export default function AuthPage({ onLogin }) {
  const [mode, setMode] = useState("login"); // "login" or "signup"
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");
    setBusy(true);

    if (mode === "signup") {
      const signup = await request("/auth/signup", {
        method: "POST",
        body: { username, email, password },
      });
      if (signup.status === 409) {
        setMessage("That email is already registered.");
        setBusy(false);
        return;
      }
      if (!signup.ok) {
        setMessage(
          signup.status === 0
            ? BACKEND_DOWN
            : "Could not sign up. That username may already be taken."
        );
        setBusy(false);
        return;
      }
    }

    // After signup we log in straight away
    const login = await request("/auth/login", {
      method: "POST",
      body: { username, password },
    });
    setBusy(false);

    if (login.ok) {
      onLogin(login.data); // { id, username, email }
    } else if (login.status === 401) {
      setMessage("Wrong username or password.");
    } else {
      setMessage(BACKEND_DOWN);
    }
  }

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>{APP_NAME}</h1>
        <h2>{mode === "login" ? "Log in" : "Create an account"}</h2>

        <input
          type="text"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />

        {mode === "signup" && (
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        )}

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={mode === "signup" ? 8 : undefined}
          required
        />

        {message && <p className="error">{message}</p>}

        <button className="primary" type="submit" disabled={busy}>
          {busy ? "Please wait..." : mode === "login" ? "Log in" : "Sign up"}
        </button>

        <button
          type="button"
          className="link"
          onClick={() => {
            setMode(mode === "login" ? "signup" : "login");
            setMessage("");
          }}
        >
          {mode === "login"
            ? "No account yet? Sign up"
            : "Already have an account? Log in"}
        </button>
      </form>
    </div>
  );
}
