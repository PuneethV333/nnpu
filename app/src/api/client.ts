import { AxiosError, create, InternalAxiosRequestConfig } from "axios";
import { requireBackendUrl } from "$/config/env";
import { tokenStore } from "$/store/tokenStore";
import { RefreshResponseSchema } from "$/types/auth";

const apiBaseUrl = `${requireBackendUrl()}/v1`;


type SessionExpiredListener = () => void;
let sessionExpiredListener: SessionExpiredListener | null = null;
export function onSessionExpired(listener: SessionExpiredListener) {
  sessionExpiredListener = listener;
  return () => {
    if (sessionExpiredListener === listener) {
      sessionExpiredListener = null;
    }
  };
}

/**
 * Fired when the server answers 403. Library staff access is derived from
 * `User.isLibrarian`, so a revoked librarian must refetch `/auth/me` at once
 * rather than keep a stale staff UI until the next cold start.
 */
type ForbiddenListener = () => void;
let forbiddenListener: ForbiddenListener | null = null;
export function onForbidden(listener: ForbiddenListener) {
  forbiddenListener = listener;
  return () => {
    if (forbiddenListener === listener) {
      forbiddenListener = null;
    }
  };
}

// The backend enables URI versioning with defaultVersion '1' and no
// controller declares an explicit @Version(), so every route is served
// under /v1. Without this prefix every request 404s.
export const api = create({
  baseURL: apiBaseUrl,
  timeout: 15000
})

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await tokenStore.getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
})

const refreshClient = create({ baseURL: apiBaseUrl, timeout: 15000 });

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = await tokenStore.getRefreshToken();
  if (!refreshToken) return null;

  const res = await refreshClient.post("/auth/refresh", { refreshToken });
  const parsed = RefreshResponseSchema.parse(res.data);
  await tokenStore.saveTokens(parsed.accessToken, parsed.refreshToken);
  return parsed.accessToken;
}


api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as | (InternalAxiosRequestConfig & { _retried?: boolean }) | null;
    if (error.response?.status === 403) forbiddenListener?.();
    const is401 = error.response?.status === 401;

    // Only the credential endpoints are exempt from the refresh path.
    //
    // `/auth/login` must be: a 401 there means the password is wrong, not that
    // the session expired. Running it through the refresh path made a mistyped
    // password do two harmful things: `refreshAccessToken` found no refresh
    // token and threw, so the caller received `Error('no refresh token
    // available')` instead of the AxiosError with its 401 — which is why the
    // login screen reported "Couldn't reach the server" for a wrong password —
    // and `clearSession()` fired, wiping any tokens the user still had.
    // `/auth/refresh` is exempt because it is the refresh itself.
    //
    // `/auth/me` must NOT be exempt. It is the first request of every cold
    // start, so the previous blanket `includes('/auth/')` check meant an app
    // reopened after the 30-minute access-token lifetime got a 401, skipped the
    // refresh, and had its session cleared — the user was silently logged out
    // and had to sign in again. `/auth/logout` and `/auth/change-password`
    // carry the access token too, and must refresh like any other call.
    const url = originalRequest?.url ?? '';
    const isAuthEndpoint =
      url.includes('/auth/login') || url.includes('/auth/refresh');

    if (!is401 || !originalRequest || originalRequest._retried || isAuthEndpoint) {
      return Promise.reject(error);
    }

    originalRequest._retried = true;

    try {
      // A second 401 while a refresh is already in flight must join that
      // refresh rather than skip it — falling through would resolve with
      // `undefined` and blow up on the caller's `res.data`.
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null
        })
      }

      const newAccessToken = await refreshPromise;

      if (!newAccessToken) {
        throw new Error('no refresh token available');
      }

      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
      return api(originalRequest);
    } catch (refreshError) {
      await tokenStore.clearTokens();
      sessionExpiredListener?.();
      return Promise.reject(refreshError);
    }
  }
)
