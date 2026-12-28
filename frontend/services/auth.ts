import { API_ENDPOINTS, SECURE_STORAGE_KEYS } from '../constants/api';
import type {
  RefreshTokenRequest,
  TokenResponse,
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
    getItem: (key) => secureStore.getItemAsync(key),
    setItem: (key, value) => secureStore.setItemAsync(key, value),
    deleteItem: (key) => secureStore.deleteItemAsync(key),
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
const authListeners = new Set<AuthEventListener>();

function emitAuthEvent(event: AuthEvent): void {
  for (const listener of authListeners) {
    listener(event);
  }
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

async function persistSession(tokenResponse: TokenResponse): Promise<void> {
  accessTokenMemory = tokenResponse.access_token;
  currentUserMemory = tokenResponse.user;

  if (tokenResponse.refresh_token) {
    await tokenStorage.setItem(
      SECURE_STORAGE_KEYS.refreshToken,
      tokenResponse.refresh_token
    );
  }
  await tokenStorage.setItem(
    SECURE_STORAGE_KEYS.sessionUser,
    JSON.stringify(tokenResponse.user)
  );
}

export async function clearLocalCredentials(): Promise<void> {
  accessTokenMemory = null;
  currentUserMemory = null;
  await Promise.all([
    tokenStorage.deleteItem(SECURE_STORAGE_KEYS.refreshToken),
    tokenStorage.deleteItem(SECURE_STORAGE_KEYS.sessionUser),
  ]);
}

export async function refreshSession(): Promise<string | null> {
  const refreshToken = await tokenStorage.getItem(
    SECURE_STORAGE_KEYS.refreshToken
  );
  if (!refreshToken) {
    return null;
  }

  try {
    const response = await apiRequest<TokenResponse, RefreshTokenRequest>(
      API_ENDPOINTS.auth.refresh,
      {
        method: 'POST',
        body: { refresh_token: refreshToken },
        skipAuth: true,
        skipAuthRefresh: true,
      }
    );
    await persistSession(response);
    return response.access_token;
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403 || error.status === 404)
    ) {
      await clearLocalCredentials();
    }
    return null;
  }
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
): Promise<TokenResponse> {
  const response = await apiRequest<TokenResponse, UserRegisterRequest>(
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

export async function login(payload: UserLoginRequest): Promise<TokenResponse> {
  const response = await apiRequest<TokenResponse, UserLoginRequest>(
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

export async function demoLogin(): Promise<TokenResponse> {
  const response = await apiRequest<TokenResponse>(API_ENDPOINTS.auth.demo, {
    method: 'POST',
    skipAuth: true,
  });
  await persistSession(response);
  emitAuthEvent({ type: 'signed_in', user: response.user });
  return response;
}

/**
 * Restore session from SecureStore on app launch or foreground resume.
 * Uses refresh token if available, or validates an existing in-memory access token via `/auth/me`.
 */
export async function restoreSession(): Promise<UserRead | null> {
  if (!accessTokenMemory) {
    const refreshed = await refreshSession();
    if (!refreshed) {
      return null;
    }
  }

  try {
    const user = await getMe();
    currentUserMemory = user;
    emitAuthEvent({ type: 'session_restored', user });
    return user;
  } catch {
    await clearLocalCredentials();
    return null;
  }
}

/**
 * Re-validate session when the React Native app returns from background (`AppState === 'active'`).
 */
export async function handleAppResume(): Promise<UserRead | null> {
  if (!accessTokenMemory && !(await tokenStorage.getItem(SECURE_STORAGE_KEYS.refreshToken))) {
    return null;
  }
  return restoreSession();
}

export async function logout(): Promise<void> {
  const refreshToken = await tokenStorage.getItem(
    SECURE_STORAGE_KEYS.refreshToken
  );
  try {
    if (accessTokenMemory || refreshToken) {
      await apiRequest<void, { refresh_token?: string }>(
        API_ENDPOINTS.auth.logout,
        {
          method: 'POST',
          body: refreshToken ? { refresh_token: refreshToken } : undefined,
          skipAuthRefresh: true,
        }
      );
    }
  } catch (error) {
    // Backend logout endpoint may not be implemented yet; always clear local credentials.
    if (!(error instanceof ApiError && (error.status === 404 || error.status === 405))) {
      // Ignore transport errors during logout so user is never trapped signed in.
    }
  } finally {
    await clearLocalCredentials();
    emitAuthEvent({ type: 'signed_out' });
  }
}

/**
 * Fetch current authenticated user profile (`GET /api/v1/auth/me` with fallback to `/api/v1/users/me`).
 */
export async function getMe(signal?: AbortSignal): Promise<UserRead> {
  try {
    const user = await apiRequest<UserRead>(API_ENDPOINTS.auth.me, {
      method: 'GET',
      signal,
    });
    currentUserMemory = user;
    return user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      const user = await apiRequest<UserRead>(API_ENDPOINTS.users.me, {
        method: 'GET',
        signal,
      });
      currentUserMemory = user;
      return user;
    }
    throw error;
  }
}

/**
 * Update current user profile (`PATCH /api/v1/users/me`).
 * Pending backend implementation on Sumit's branch if 404/405 is returned.
 */
export async function updateMe(payload: UserUpdateRequest): Promise<UserRead> {
  const user = await apiRequest<UserRead, UserUpdateRequest>(
    API_ENDPOINTS.users.me,
    {
      method: 'PATCH',
      body: payload,
    }
  );
  currentUserMemory = user;
  await tokenStorage.setItem(
    SECURE_STORAGE_KEYS.sessionUser,
    JSON.stringify(user)
  );
  return user;
}

/**
 * Delete current user account (`DELETE /api/v1/users/me`) and wipe all local credentials.
 * Pending backend implementation on Sumit's branch if 404/405 is returned.
 */
export async function deleteMe(): Promise<void> {
  await apiRequest<void>(API_ENDPOINTS.users.me, {
    method: 'DELETE',
  });
  await clearLocalCredentials();
  emitAuthEvent({ type: 'account_deleted' });
}
