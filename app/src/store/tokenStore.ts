import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = "sms_access_token";
const REFRESH_TOKEN_KEY = "sms_refresh_token";

// expo-secure-store has no web implementation: on web its methods calls a
// missing native module (`getValueWithKeyAsync is not a function`), which
// rejected the AuthProvider's startup effect and left the app stuck on the
// "Signing you in…" splash forever. Fall back to localStorage (plus an
// in-memory map when storage is blocked, e.g. private browsing).
const memoryFallback = new Map<string, string>();

const getWebStorage = (): Storage | null => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Accessing localStorage can throw in sandboxed/private contexts.
  }
  return null;
};

const getWebItem = (key: string): Promise<string | null> => {
  const storage = getWebStorage();
  try {
    const value = storage?.getItem(key) ?? null;
    return Promise.resolve(value ?? memoryFallback.get(key) ?? null);
  } catch {
    return Promise.resolve(memoryFallback.get(key) ?? null);
  }
};

const setWebItem = (key: string, value: string): Promise<void> => {
  memoryFallback.set(key, value);
  try {
    getWebStorage()?.setItem(key, value);
  } catch {
    // Keep the in-memory copy when persistent storage is unavailable.
  }
  return Promise.resolve();
};

const deleteWebItem = (key: string): Promise<void> => {
  memoryFallback.delete(key);
  try {
    getWebStorage()?.removeItem(key);
  } catch {
    // Ignore storage failures; the in-memory copy is already gone.
  }
  return Promise.resolve();
};

const isWeb = Platform.OS === 'web';

export const tokenStore = {
  async getAccessToken(): Promise<string | null> {
    return isWeb
      ? getWebItem(ACCESS_TOKEN_KEY)
      : SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return isWeb
      ? getWebItem(REFRESH_TOKEN_KEY)
      : SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  },

  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    if (isWeb) {
      await Promise.all([
        setWebItem(ACCESS_TOKEN_KEY, accessToken),
        setWebItem(REFRESH_TOKEN_KEY, refreshToken),
      ]);
      return;
    }
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
  },

  async clearTokens(): Promise<void> {
    if (isWeb) {
      await Promise.all([
        deleteWebItem(ACCESS_TOKEN_KEY),
        deleteWebItem(REFRESH_TOKEN_KEY),
      ]);
      return;
    }
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  }
}
