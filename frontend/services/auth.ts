import { API_ENDPOINTS, SECURE_STORAGE_KEYS } from '../constants/api';
import type {
  AuthTokenResponse,
  LogoutRequest,
  RefreshTokenRequest,
  UserLoginRequest,
  UserRead,
  UserRegisterRequest,
  UserUpdateRequest,
} from '../types/api';
import { ApiError, apiRequest, configureApiAuthHooks } from './api';

/**
 * Storage contract compatible with `expo-secure-store`.
 * Never use browser localStorage, cookies, or unencrypted AsyncStorage for tokens.
 */
export interface SecureTokenStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

/**
 * Minimal subset of `expo-secure-store` consumed by the adapter.
 */
export interface ExpoSecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export function createExpoSecureStoreAdapter(
  secureStore: ExpoSecureStoreLike
): SecureTokenStorage {
  return {
    getItem: async (key) => {
      try {
        return await secureStore.getItemAsync(key);
      } catch {
        return null;
      }
    },
    setItem: async (key, value) => {
      try {
        await secureStore.setItemAsync(key, value);
      } catch {
        // Ignore SecureStore write errors so credential values are never surfaced in error logs.
      }
    },
    deleteItem: async (key) => {
      try {
        await secureStore.deleteItemAsync(key);
      } catch {
        // Ignore SecureStore deletion errors during cleanup.
      }
    },
  };
}

function createInMemoryStorage(): SecureTokenStorage {
  const store = new Map<string, string>();
  return {
    getItem: async (key) => store.get(key) ?? null,
    setItem: async (key, value) => {
      store.set(key, value);
    },
    deleteItem: async (key) => {
      store.delete(key);
    },
  };
}

export type AuthEvent =
  | { type: 'signed_in'; user: UserRead }
  | { type: 'session_restored'; user: UserRead }
  | { type: 'signed_out' }
  | { type: 'session_expired' }
  | { type: 'account_deleted' };

type AuthEventListener = (event: AuthEvent) => void;

let tokenStorage: SecureTokenStorage = createInMemoryStorage();
let accessTokenMemory: string | null = null;
let currentUserMemory: UserRead | null = null;
let sessionGeneration = 0;
let activeRefreshSessionPromise: Promise<string | null> | null = null;
let activeRestorePromise: Promise<UserRead | null> | null = null;
const authListeners = new Set<AuthEventListener>();

function emitAuthEvent(event: AuthEvent): void {
  authListeners.forEach((listener) => {
    listener(event);
  });
}

export function onAuthEvent(listener: AuthEventListener): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

export function configureAuthStorage(storage: SecureTokenStorage): void {
  tokenStorage = storage;
}

export function getAccessTokenInMemory(): string | null {
  return accessTokenMemory;
}

export function getCurrentUserInMemory(): UserRead | null {
  return currentUserMemory;
}

async function safeStorageGet(key: string): Promise<string | null> {
  try {
    return await tokenStorage.getItem(key);
  } catch {
    return null;
  }
}

async function safeStorageSet(key: string, value: string): Promise<void> {
  try {
    await tokenStorage.setItem(key, value);
  } catch {
    // Keep in-memory session functional without surfacing raw secrets.
  }
}

async function safeStorageDelete(key: string): Promise<void> {
  try {
    await tokenStorage.deleteItem(key);
  } catch {
    // Ignore storage deletion errors during credential cleanup.
  }
}

async function persistSession(tokenResponse: AuthTokenResponse): Promise<void> {
  sessionGeneration += 1;
  accessTokenMemory = tokenResponse.access_token;
  currentUserMemory = tokenResponse.user;

  await safeStorageSet(
    SECURE_STORAGE_KEYS.refreshToken,
    tokenResponse.refresh_token
  );
  await safeStorageSet(
    SECURE_STORAGE_KEYS.sessionUser,
    JSON.stringify(tokenResponse.user)
  );
}

export async function clearLocalCredentials(): Promise<void> {
  sessionGeneration += 1;
  accessTokenMemory = null;
  currentUserMemory = null;
  await Promise.all([
    safeStorageDelete(SECURE_STORAGE_KEYS.refreshToken),
    safeStorageDelete(SECURE_STORAGE_KEYS.sessionUser),
  ]);
}

async function executeRefreshSession(): Promise<string | null> {
  const startGeneration = sessionGeneration;
  const refreshToken = await safeStorageGet(SECURE_STORAGE_KEYS.refreshToken);
  if (
    !refreshToken ||
    !refreshToken.trim() ||
    sessionGeneration !== startGeneration
  ) {
    return null;
  }

  try {
    const response = await apiRequest<AuthTokenResponse, RefreshTokenRequest>(
      API_ENDPOINTS.auth.refresh,
      {
        method: 'POST',
        body: { refresh_token: refreshToken },
        skipAuth: true,
        skipAuthRefresh: true,
      }
    );
    if (sessionGeneration !== startGeneration) {
      return null;
    }
    await persistSession(response);
    return response.access_token;
  } catch (error) {
    if (
      sessionGeneration === startGeneration &&
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403 || error.status === 404)
    ) {
      await clearLocalCredentials();
    }
    return null;
  }
}

export function refreshSession(): Promise<string | null> {
  if (!activeRefreshSessionPromise) {
    activeRefreshSessionPromise = executeRefreshSession().finally(() => {
      activeRefreshSessionPromise = null;
    });
  }
  return activeRefreshSessionPromise;
}

configureApiAuthHooks({
  getAccessToken: () => accessTokenMemory,
  refreshAccessToken: refreshSession,
  onSessionExpired: async () => {
    await clearLocalCredentials();
    emitAuthEvent({ type: 'session_expired' });
  },
});

export async function register(
  payload: UserRegisterRequest
): Promise<AuthTokenResponse> {
  const response = await apiRequest<AuthTokenResponse, UserRegisterRequest>(
    API_ENDPOINTS.auth.register,
    {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }
  );
  await persistSession(response);
  emitAuthEvent({ type: 'signed_in', user: response.user });
  return response;
}

export async function login(
  payload: UserLoginRequest
): Promise<AuthTokenResponse> {
  const response = await apiRequest<AuthTokenResponse, UserLoginRequest>(
    API_ENDPOINTS.auth.login,
    {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }
  );
  await persistSession(response);
  emitAuthEvent({ type: 'signed_in', user: response.user });
  return response;
}

async function executeRestoreSession(): Promise<UserRead | null> {
  const initialGeneration = sessionGeneration;
  if (!accessTokenMemory) {
    const refreshed = await refreshSession();
    if (!refreshed || sessionGeneration === initialGeneration) {
      return null;
    }
  }

  const activeGeneration = sessionGeneration;
  try {
    const user = await getMe();
    if (sessionGeneration !== activeGeneration) {
      return null;
    }
    currentUserMemory = user;
    emitAuthEvent({ type: 'session_restored', user });
    return user;
  } catch (error) {
    if (
      sessionGeneration === activeGeneration &&
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403)
    ) {
      await clearLocalCredentials();
    }
    return null;
  }
}

/**
 * Restore session from SecureStore on app launch or foreground resume.
 * Single-flight guarded to prevent duplicate restoration or refresh requests.
 */
export function restoreSession(): Promise<UserRead | null> {
  if (!activeRestorePromise) {
    activeRestorePromise = executeRestoreSession().finally(() => {
      activeRestorePromise = null;
    });
  }
  return activeRestorePromise;
}

/**
 * Re-validate session when the React Native app returns from background (`AppState === 'active'`).
 */
export async function handleAppResume(): Promise<UserRead | null> {
  if (
    !accessTokenMemory &&
    !(await safeStorageGet(SECURE_STORAGE_KEYS.refreshToken))
  ) {
    return null;
  }
  return restoreSession();
}

export type AppStateValue = 'active' | 'background' | 'inactive' | 'unknown' | 'extension';

/**
 * Create an AppState change listener that calls `handleAppResume()` only on
 * background/inactive -> active transitions.
 */
export function createAppStateChangeHandler(
  initialState: AppStateValue = 'active',
  onResume: () => Promise<unknown> = handleAppResume
): (nextState: AppStateValue) => void {
  let previousState: AppStateValue = initialState;

  return (nextState: AppStateValue) => {
    const wasBackgrounded =
      previousState === 'background' || previousState === 'inactive';
    previousState = nextState;

    if (wasBackgrounded && nextState === 'active') {
      void onResume().catch(() => {
        // Unauthenticated fallback is already handled inside handleAppResume/restoreSession.
      });
    }
  };
}

export async function logout(): Promise<void> {
  const refreshToken = await safeStorageGet(SECURE_STORAGE_KEYS.refreshToken);
  try {
    if (accessTokenMemory || refreshToken) {
      await apiRequest<{ message: string }, LogoutRequest>(
        API_ENDPOINTS.auth.logout,
        {
          method: 'POST',
          body: refreshToken ? { refresh_token: refreshToken } : {},
          skipAuthRefresh: true,
        }
      );
    }
  } catch {
    // Always clear local credentials even if backend logout fails or is offline.
  } finally {
    await clearLocalCredentials();
    emitAuthEvent({ type: 'signed_out' });
  }
}

export async function getMe(signal?: AbortSignal): Promise<UserRead> {
  const user = await apiRequest<UserRead>(API_ENDPOINTS.users.me, {
    method: 'GET',
    signal,
  });
  currentUserMemory = user;
  return user;
}

export async function updateMe(payload: UserUpdateRequest): Promise<UserRead> {
  const user = await apiRequest<UserRead, UserUpdateRequest>(
    API_ENDPOINTS.users.me,
    {
      method: 'PATCH',
      body: payload,
    }
  );
  currentUserMemory = user;
  await safeStorageSet(SECURE_STORAGE_KEYS.sessionUser, JSON.stringify(user));
  return user;
}

export async function deleteMe(): Promise<void> {
  await apiRequest<void>(API_ENDPOINTS.users.me, {
    method: 'DELETE',
  });
  await clearLocalCredentials();
  emitAuthEvent({ type: 'account_deleted' });
}
