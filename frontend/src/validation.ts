export interface Credentials {
  username: string;
  email: string;
  password: string;
}

export type FieldErrors = Partial<Record<keyof Credentials, string>>;

/** What is wrong with each field, by the backend's own rules. Logging in has no email and takes any password. */
export function checkCredentials({ username, email, password }: Credentials, isSignup: boolean): FieldErrors {
  return {
    username: checkUsername(username.trim()),
    email: isSignup ? checkEmail(email.trim()) : undefined,
    password: checkPassword(password, isSignup),
  };
}

function checkUsername(username: string) {
  if (!username) return "Enter your username";
  if (/\s/.test(username)) return "Usernames can't have spaces";
  if (!/^\w+$/.test(username)) return "Use only letters, digits and underscores";
  if (username.length < 3) return "Use at least 3 characters";
  if (username.length > 32) return "Use at most 32 characters";
}

function checkEmail(email: string) {
  if (!email) return "Enter your email";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter an email like name@example.com";
}

function checkPassword(password: string, isSignup: boolean) {
  if (!password) return "Enter your password";
  if (isSignup && password.length < 8) return "Use at least 8 characters";
}
