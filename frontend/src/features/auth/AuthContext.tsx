import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { configureApiAuth } from "../../lib/api/client";
import type { LoginResponse, User } from "../../lib/api/types";

const SESSION_STORAGE_KEY = "etbs_auth_session";

interface AuthSession {
  token: string;
  user: User;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  setSession: (loginResponse: LoginResponse) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadPersistedSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (typeof parsed.token === "string" && parsed.user?.id) {
      return parsed as AuthSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<AuthSession | null>(() => loadPersistedSession());
  const tokenRef = useRef<string | null>(session?.token ?? null);

  const setSession = useCallback((loginResponse: LoginResponse) => {
    const next: AuthSession = {
      token: loginResponse.access_token,
      user: loginResponse.user,
    };
    tokenRef.current = next.token;
    setSessionState(next);
    try {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Memory state remains authoritative if sessionStorage is unavailable.
    }
  }, []);

  const logout = useCallback(() => {
    tokenRef.current = null;
    setSessionState(null);
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors on cleanup.
    }
  }, []);

  useEffect(() => {
    tokenRef.current = session?.token ?? null;
  }, [session]);

  useEffect(() => {
    configureApiAuth({
      getToken: () => tokenRef.current,
      onUnauthorized: logout,
    });
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAuthenticated: Boolean(session?.token),
      isAdmin: session?.user.role === "ADMIN",
      setSession,
      logout,
    }),
    [session, setSession, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
