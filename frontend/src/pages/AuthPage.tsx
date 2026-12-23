import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { alert, button, field, label, link, muted } from "../components/ui";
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
      <div className="grid gap-2">
        <h1>{isSignup ? "Create your account" : "Welcome back"}</h1>
        <p className="text-muted">
          {isSignup
            ? "It takes a minute, then three quick questions about what you eat."
            : "Log in to pick up your cart where you left it."}
        </p>
      </div>
      <form className="grid gap-5" onSubmit={submit}>
        <label className={label}>
          Username
          <input
            className={field}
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
          <label className={label}>
            Email
            <input
              className={field}
              type="email"
              value={email}
              required
              maxLength={254}
              autoComplete="email"
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        <label className={label}>
          Password
          <input
            className={field}
            type="password"
            value={password}
            required
            minLength={isSignup ? 8 : undefined}
            maxLength={128}
            autoComplete={isSignup ? "new-password" : "current-password"}
            onChange={(e) => setPassword(e.target.value)}
          />
          {isSignup && <span className={`${muted} font-normal`}>At least 8 characters</span>}
        </label>
        {error && (
          <p className={alert} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={button.primary} disabled={busy}>
          {isSignup ? (busy ? "Creating your account…" : "Create account") : busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p className="text-sm">
        {isSignup ? "Have an account? " : "New here? "}
        {isSignup ? (
          <Link to="/login" className={link}>
            Log in
          </Link>
        ) : (
          <Link to="/signup" className={link}>
            Create an account
          </Link>
        )}
      </p>
      <Link to="/credits" className={`${muted} justify-self-start underline underline-offset-4`}>
        Photo credits
      </Link>
    </WelcomeLayout>
  );
}
