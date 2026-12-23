import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { WelcomeLayout } from "../components/WelcomeLayout";

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const { login, signup } = useAuth();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await (isSignup ? signup(username, email, password) : login(username, password));
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <WelcomeLayout>
      <h1>{isSignup ? "Create your account" : "Welcome back"}</h1>
      <p className="lede">
        {isSignup
          ? "Good food that fits your diet, from 120 restaurants in six cities."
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
        {isSignup && (
          <label>
            Email
            <input
              type="email"
              value={email}
              required
              maxLength={254}
              autoComplete="email"
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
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
        {isSignup ? "Have an account? " : "New here? "}
        {isSignup ? <Link to="/login">Log in</Link> : <Link to="/signup">Create an account</Link>}
      </p>
      <Link to="/credits" className="muted">
        Photo credits
      </Link>
    </WelcomeLayout>
  );
}
