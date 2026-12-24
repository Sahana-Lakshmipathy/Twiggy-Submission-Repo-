import { EnvelopeSimpleIcon, UserIcon } from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "../api";
import { useAuth } from "../auth";
import { PasswordField } from "../components/PasswordField";
import { TextField } from "../components/TextField";
import { alert, button, link } from "../components/ui";
import { WelcomeLayout } from "../components/WelcomeLayout";
import { checkCredentials, type Credentials, type FieldErrors } from "../validation";

type Field = keyof Credentials;
const FIELDS: Field[] = ["username", "email", "password"];
/** Refusals that belong under a field. */
const REFUSED_FIELD: Record<string, Field> = { username_taken: "username", email_taken: "email" };

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const { login, signup } = useAuth();
  const [values, setValues] = useState<Credentials>({ username: "", email: "", password: "" });
  const [remember, setRemember] = useState(true);
  const [checked, setChecked] = useState<Field[]>([]);
  const [refused, setRefused] = useState<FieldErrors>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";
  const errors = checkCredentials(values, isSignup);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChecked(FIELDS);
    const wrong = FIELDS.find((name) => errors[name]);
    if (wrong) return event.currentTarget.querySelector<HTMLInputElement>(`[name=${wrong}]`)?.focus();
    setBusy(true);
    setError(undefined);
    const username = values.username.trim();
    try {
      await (isSignup
        ? signup(username, values.email.trim(), values.password)
        : login(username, values.password, remember));
    } catch (problem) {
      const { message } = problem as Error;
      const field = problem instanceof ApiError && REFUSED_FIELD[problem.code];
      if (field) setRefused({ [field]: message });
      else setError(message);
      setBusy(false);
    }
  }

  /** A field is checked once it is filled in and left, then on every change. */
  const bind = (name: Field) => ({
    name,
    value: values[name],
    required: true,
    error: refused[name] ?? (checked.includes(name) ? errors[name] : undefined),
    onChange: (event: { target: HTMLInputElement }) => {
      setValues({ ...values, [name]: event.target.value });
      setRefused({ ...refused, [name]: undefined });
    },
    onBlur: () => values[name] && setChecked([...checked, name]),
  });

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
      <form className="grid gap-2" onSubmit={submit} noValidate>
        <TextField
          label="Username"
          Icon={UserIcon}
          placeholder="Enter your username"
          autoComplete="username"
          autoCapitalize="none"
          {...bind("username")}
        />
        {isSignup && (
          <TextField
            label="Email"
            Icon={EnvelopeSimpleIcon}
            placeholder="name@example.com"
            type="email"
            maxLength={254}
            autoComplete="email"
            {...bind("email")}
          />
        )}
        <PasswordField
          placeholder={isSignup ? "Choose a password" : "Enter your password"}
          hint={isSignup ? "At least 8 characters" : undefined}
          maxLength={128}
          autoComplete={isSignup ? "new-password" : "current-password"}
          {...bind("password")}
        />
        {!isSignup && (
          <label className="mb-3 flex items-center gap-2 justify-self-start text-sm">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Remember me
          </label>
        )}
        {error && (
          <p className={alert} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={button.primary} disabled={busy}>
          {isSignup ? (busy ? "Creating your account…" : "Create account") : busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p className="text-center text-sm">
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
    </WelcomeLayout>
  );
}
