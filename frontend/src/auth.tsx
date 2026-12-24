import { createContext, type ReactNode, useCallback, useContext, useState } from "react";
import { ApiError, api, setSession } from "./api";
import type { Profile, ProfileInput } from "./types";
import { type Loaded, useLoad } from "./useLoad";

const STORAGE_KEY = "twiggy.token";

interface Auth {
  signedIn: boolean;
  profile: Loaded<Profile>;
  /** True until a new account has a profile. The backend refuses everything else before that. */
  needsProfile: boolean;
  /** Without `remember`, closing the browser tab logs out. */
  login: (username: string, password: string, remember: boolean) => Promise<void>;
  signup: (username: string, email: string, password: string) => Promise<void>;
  saveProfile: (profile: ProfileInput) => Promise<Profile>;
  logout: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY));
  const [justSignedUp, setJustSignedUp] = useState(false);

  const keep = useCallback((next: string | null, remember = true) => {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (next) (remember ? localStorage : sessionStorage).setItem(STORAGE_KEY, next);
    setToken(next);
  }, []);

  // Set during render, so requests made by children's first effects already carry it.
  setSession(token, () => keep(null));
  const profile = useLoad(token, api.profile);

  const auth: Auth = {
    signedIn: token !== null,
    profile,
    needsProfile: isProfileNeeded(profile.error) || (justSignedUp && !profile.data),
    login: async (username, password, remember) => {
      const { access_token } = await api.login(username, password);
      setJustSignedUp(false);
      keep(access_token, remember);
    },
    signup: async (username, email, password) => {
      const { access_token } = await api.signup(username, email, password);
      setJustSignedUp(true); // skips a flash of the shop while the profile request is on its way
      keep(access_token);
    },
    saveProfile: async (input) => {
      const saved = await api.saveProfile(input);
      profile.replace(saved);
      return saved;
    },
    logout: () => {
      api.logout().catch(() => {}); // the token expires on its own if this fails
      keep(null);
    },
  };
  return <AuthContext value={auth}>{children}</AuthContext>;
}

const isProfileNeeded = (error?: Error) => error instanceof ApiError && error.code === "profile_needed";

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth needs an AuthProvider");
  return auth;
}
