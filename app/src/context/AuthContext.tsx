import React, {
  createContext,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CurrentUser, Role } from "$/types/auth";
import { tokenStore } from "$/store/tokenStore";
import * as authApi from "$/api/auth";
import { onForbidden, onSessionExpired } from "$/api/client";
import { router } from "expo-router";

type AuthState = {
  isLoading: boolean;
  isAuthenticated: boolean;
  user: CurrentUser | null;
  role: Role | null;
};

type AuthContextValue = AuthState & {
  login: (authId: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<AuthState>({
    isLoading: true,
    isAuthenticated: false,
    user: null,
    role: null,
  });

  const clearSession = useCallback(async () => {
    try {
      await tokenStore.clearTokens();
    } catch (err) {
      // A storage failure must not leave the app stuck in `isLoading`.
      console.warn('[auth] failed to clear stored tokens', err);
    }
    setState({
      isLoading: false,
      isAuthenticated: false,
      user: null,
      role: null,
    });
  }, []);

  const loadCurrentUser = useCallback(async () => {
    const me = await authApi.getMe();
    setState({
      isLoading: false,
      isAuthenticated: true,
      user: me.data,
      role: me.data.role,
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const bootstrapAuth = async () => {
      try {
        const [accessToken, refreshToken] = await Promise.all([
          tokenStore.getAccessToken(),
          tokenStore.getRefreshToken(),
        ]);

        // A missing access token does not mean the session is gone: it expires
        // after 30 minutes while the refresh token stays valid. Clearing here
        // signed the user out on every cold start after that. Let `getMe()` go
        // through the client interceptor, which refreshes on its 401 when a
        // refresh token is available; only an empty store is a logged-out state.
        if (!accessToken && !refreshToken) {
          await clearSession();
          return;
        }

        try {
          await loadCurrentUser();
        } catch {
          if (!cancelled) await clearSession();
        }
      } catch (err) {
        console.warn('[auth] failed to restore session', err);
        if (!cancelled) await clearSession();
      }
    };
    void bootstrapAuth();
    return () => {
      cancelled = true;
    };
  }, [loadCurrentUser, clearSession]);

  useEffect(() => {
    return onSessionExpired(() => {
      void clearSession();
    });
  }, [clearSession]);

  // A 403 usually means permissions changed (e.g. librarian access revoked).
  // Refresh `/auth/me` so `isLibrarian` and the staff screens update at once.
  const refreshingUser = useRef(false);
  useEffect(() => {
    return onForbidden(() => {
      if (refreshingUser.current) return;
      refreshingUser.current = true;
      void loadCurrentUser()
        .catch(() => undefined)
        .finally(() => {
          refreshingUser.current = false;
        });
    });
  }, [loadCurrentUser]);

  const login = useCallback(
    async (authId: string, password: string) => {
      const res = await authApi.loginApi(authId, password);
      await tokenStore.saveTokens(res.accessToken, res.refreshToken);
      await loadCurrentUser();
    },
    [loadCurrentUser],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local credentials even when the server is unreachable.
    } finally {
      await clearSession();
      router.replace('/(auth)/login');
    }
  }, [clearSession]);

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      const res = await authApi.changePassword(oldPassword, newPassword);
      await tokenStore.saveTokens(res.accessToken, res.refreshToken);
      await loadCurrentUser();
    },
    [loadCurrentUser],
  );

  const value = useMemo(
    () => ({ ...state, login, logout, refreshUser: loadCurrentUser, changePassword }),
    [state, login, logout, loadCurrentUser, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
