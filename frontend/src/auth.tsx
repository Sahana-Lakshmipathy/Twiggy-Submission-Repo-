import { createContext, type ReactNode, useCallback, useContext, useState } from "react";
import { api, setSession } from "./api";
import type { Profile, ProfileInput } from "./types";
import { type Loaded, useLoad } from "./useLoad";

const STORAGE_KEY = "twiggy.token";

interface Auth {
  signedIn: boolean;
  profile: Loaded<Profile>;
  login: (username: string, password: string) => Promise<void>;
  signup: (username: string, password: string, profile: ProfileInput) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_KEY));

  const keep = useCallback((next: string | null) => {
    if (next) localStorage.setItem(STORAGE_KEY, next);
    else localStorage.removeItem(STORAGE_KEY);
    setToken(next);
  }, []);

  // Set during render, so requests made by children's first effects already carry it.
  setSession(token, () => keep(null));
  const profile = useLoad(token, api.profile);

  const auth: Auth = {
    signedIn: token !== null,
    profile,
    login: async (username, password) => keep((await api.login(username, password)).access_token),
    signup: async (username, password, input) => keep((await api.signup(username, password, input)).access_token),
    logout: () => {
      api.logout().catch(() => {}); // the token expires on its own if this fails
      keep(null);
    },
  };
  return <AuthContext value={auth}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth needs an AuthProvider");
  return auth;
}
