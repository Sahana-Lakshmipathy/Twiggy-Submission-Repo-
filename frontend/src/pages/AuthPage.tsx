import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { EMPTY_PROFILE, ProfileFields } from "../components/ProfileFields";

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const { login, signup } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await (isSignup ? signup(username, password, profile) : login(username, password));
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <p className="brand">
        <img src="/twig.svg" alt="" width="28" height="28" />
        Twiggy
      </p>
      <h1>{isSignup ? "Tell us how you eat" : "Welcome back"}</h1>
      <p className="lede">
        {isSignup
          ? "We only show dishes that fit your diet and allergies."
          : "Log in to pick up your cart where you left it."}
      </p>
      <form onSubmit={submit}>
        <label>
          Username
          <input
            value={username}
            required
            pattern="[A-Za-z0-9_]{3,32}"
            title="3 to 32 letters, digits or underscores"
            autoComplete="username"
            autoCapitalize="none"
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            required
            minLength={isSignup ? 8 : undefined}
            maxLength={128}
            autoComplete={isSignup ? "new-password" : "current-password"}
            onChange={(e) => setPassword(e.target.value)}
          />
          {isSignup && <span className="muted">At least 8 characters</span>}
        </label>
        {isSignup && <ProfileFields value={profile} onChange={setProfile} />}
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy}>
          {isSignup ? (busy ? "Creating your account…" : "Create account") : busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p>
        {isSignup ? (
          <>
            Have an account? <Link to="/login">Log in</Link>
          </>
        ) : (
          <>
            New here? <Link to="/signup">Create an account</Link>
          </>
        )}
      </p>
    </main>
  );
}
