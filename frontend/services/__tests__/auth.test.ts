import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { SECURE_STORAGE_KEYS } from '../../constants/api';
import { apiRequest, setNetworkOnlineState } from '../api';
import {
  clearLocalCredentials,
  configureAuthStorage,
  createAppStateChangeHandler,
  createExpoSecureStoreAdapter,
  deleteMe,
  getAccessTokenInMemory,
  getCurrentUserInMemory,
  handleAppResume,
  login,
  logout,
  onAuthEvent,
  refreshSession,
  register,
  restoreSession,
  type AuthEvent,
  type ExpoSecureStoreLike,
} from '../auth';

function createMockSecureStore(initial: Record<string, string> = {}): {
  store: Map<string, string>;
  module: ExpoSecureStoreLike;
} {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    module: {
      getItemAsync: async (key) => store.get(key) ?? null,
      setItemAsync: async (key, value) => {
        store.set(key, value);
      },
      deleteItemAsync: async (key) => {
        store.delete(key);
      },
    },
  };
}

const SAMPLE_USER = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Ayush',
  email: 'ayush@reclaim.app',
  onboarding_completed: true,
  created_at: '2026-12-28T00:00:00Z',
  updated_at: '2026-12-28T00:00:00Z',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(async () => {
  setNetworkOnlineState(true);
  const { module } = createMockSecureStore();
  configureAuthStorage(createExpoSecureStoreAdapter(module));
  await clearLocalCredentials();
});

test('SecureStore adapter stores, reads, and deletes refresh token using stable key', async () => {
  const { store, module } = createMockSecureStore();
  const adapter = createExpoSecureStoreAdapter(module);

  await adapter.setItem(SECURE_STORAGE_KEYS.refreshToken, 'refresh-abc-123');
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), 'refresh-abc-123');
  assert.equal(
    await adapter.getItem(SECURE_STORAGE_KEYS.refreshToken),
    'refresh-abc-123'
  );

  await adapter.deleteItem(SECURE_STORAGE_KEYS.refreshToken);
  assert.equal(await adapter.getItem(SECURE_STORAGE_KEYS.refreshToken), null);
});

test('login persists refresh token in SecureStore, keeps access token in memory, and restoreSession recovers user', async () => {
  const { store, module } = createMockSecureStore();
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/login')) {
      return jsonResponse({
        access_token: 'access-1',
        refresh_token: 'refresh-1',
        token_type: 'bearer',
        expires_in: 900,
        user: SAMPLE_USER,
      });
    }
    if (url.endsWith('/api/v1/auth/refresh')) {
      return jsonResponse({
        access_token: 'access-2',
        refresh_token: 'refresh-2',
        token_type: 'bearer',
        expires_in: 900,
        user: SAMPLE_USER,
      });
    }
    if (url.endsWith('/api/v1/users/me')) {
      return jsonResponse(SAMPLE_USER);
    }
    return jsonResponse({ detail: 'Not found' }, 404);
  }) as typeof fetch;

  await login({ email: 'ayush@reclaim.app', password: 'password123' });
  assert.equal(getAccessTokenInMemory(), 'access-1');
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), 'refresh-1');

  // Simulate cold start: keep SecureStore refresh token, clear only in-memory access token via new session check
  const restored = await restoreSession();
  assert.equal(restored?.email, SAMPLE_USER.email);
  assert.equal(getCurrentUserInMemory()?.id, SAMPLE_USER.id);
});

test('expired/invalid refresh token clears local credentials and leaves app unauthenticated', async () => {
  const { store, module } = createMockSecureStore({
    [SECURE_STORAGE_KEYS.refreshToken]: 'expired-refresh-token',
  });
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  globalThis.fetch = (async () =>
    jsonResponse({ detail: 'Refresh token expired' }, 401)) as typeof fetch;

  const restored = await restoreSession();
  assert.equal(restored, null);
  assert.equal(getAccessTokenInMemory(), null);
  assert.equal(getCurrentUserInMemory(), null);
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), undefined);
});

test('concurrent refreshSession and 401 apiRequest calls trigger only a single refresh request', async () => {
  const { module } = createMockSecureStore({
    [SECURE_STORAGE_KEYS.refreshToken]: 'refresh-initial',
  });
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  let refreshCalls = 0;
  let protectedCalls = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/refresh')) {
      refreshCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return jsonResponse({
        access_token: 'access-fresh',
        refresh_token: 'refresh-rotated',
        token_type: 'bearer',
        expires_in: 900,
        user: SAMPLE_USER,
      });
    }
    if (url.endsWith('/api/v1/situations')) {
      protectedCalls += 1;
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      if (auth === 'Bearer access-fresh') {
        return jsonResponse([]);
      }
      return jsonResponse({ detail: 'Expired' }, 401);
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  const [r1, r2, r3] = await Promise.all([
    refreshSession(),
    refreshSession(),
    apiRequest<unknown[]>('/situations', { dedupeKey: 'test-1' }),
  ]);

  assert.equal(r1, 'access-fresh');
  assert.equal(r2, 'access-fresh');
  assert.deepEqual(r3, []);
  assert.equal(refreshCalls, 1);
  assert.equal(protectedCalls, 2);
});

test('logout clears in-memory and SecureStore credentials even when remote logout fails', async () => {
  const { store, module } = createMockSecureStore();
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/login')) {
      return jsonResponse({
        access_token: 'access-live',
        refresh_token: 'refresh-live',
        token_type: 'bearer',
        expires_in: 900,
        user: SAMPLE_USER,
      });
    }
    if (url.endsWith('/api/v1/auth/logout')) {
      return jsonResponse({ detail: 'Server error' }, 500);
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  await login({ email: 'ayush@reclaim.app', password: 'password123' });
  assert.equal(getAccessTokenInMemory(), 'access-live');

  await logout();
  assert.equal(getAccessTokenInMemory(), null);
  assert.equal(getCurrentUserInMemory(), null);
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), undefined);
});

test('AppState handler triggers resume only on background/inactive -> active transitions', async () => {
  let resumeCalls = 0;
  const handler = createAppStateChangeHandler('active', async () => {
    resumeCalls += 1;
  });

  handler('active');
  assert.equal(resumeCalls, 0);

  handler('background');
  assert.equal(resumeCalls, 0);

  handler('active');
  assert.equal(resumeCalls, 1);

  handler('inactive');
  handler('active');
  assert.equal(resumeCalls, 2);
});

test('SecureStore read/write/delete failures do not throw or leak sensitive data', async () => {
  const failingSecureStore: ExpoSecureStoreLike = {
    getItemAsync: async () => {
      throw new Error('Keychain locked');
    },
    setItemAsync: async () => {
      throw new Error('Keychain write failed');
    },
    deleteItemAsync: async () => {
      throw new Error('Keychain delete failed');
    },
  };
  const adapter = createExpoSecureStoreAdapter(failingSecureStore);
  configureAuthStorage(adapter);

  assert.equal(await adapter.getItem(SECURE_STORAGE_KEYS.refreshToken), null);
  await adapter.setItem(SECURE_STORAGE_KEYS.refreshToken, 'secret-value');
  await adapter.deleteItem(SECURE_STORAGE_KEYS.refreshToken);

  const restored = await restoreSession();
  assert.equal(restored, null);
  await logout();
  assert.equal(getAccessTokenInMemory(), null);
});

test('logout while refresh is in flight discards refresh response and keeps credentials cleared', async () => {
  const { store, module } = createMockSecureStore({
    [SECURE_STORAGE_KEYS.refreshToken]: 'refresh-before-logout',
  });
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  let resolveRefresh!: (res: Response) => void;
  let notifyRefreshStarted!: () => void;
  const refreshStarted = new Promise<void>((resolve) => {
    notifyRefreshStarted = resolve;
  });

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/refresh')) {
      notifyRefreshStarted();
      return new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      });
    }
    if (url.endsWith('/api/v1/auth/logout')) {
      return jsonResponse({ message: 'Logged out' });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  const refreshPromise = refreshSession();
  await refreshStarted;

  await logout();
  resolveRefresh(
    jsonResponse({
      access_token: 'stale-access-after-logout',
      refresh_token: 'stale-refresh-after-logout',
      token_type: 'bearer',
      expires_in: 900,
      user: SAMPLE_USER,
    })
  );

  const refreshedToken = await refreshPromise;
  assert.equal(refreshedToken, null);
  assert.equal(getAccessTokenInMemory(), null);
  assert.equal(getCurrentUserInMemory(), null);
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), undefined);
});

test('transient getMe() network failure after successful refresh preserves persisted refresh token', async () => {
  const { store, module } = createMockSecureStore({
    [SECURE_STORAGE_KEYS.refreshToken]: 'refresh-valid',
  });
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/refresh')) {
      return jsonResponse({
        access_token: 'access-rotated',
        refresh_token: 'refresh-rotated',
        token_type: 'bearer',
        expires_in: 900,
        user: SAMPLE_USER,
      });
    }
    if (url.endsWith('/api/v1/users/me')) {
      throw new TypeError('Network request failed');
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  const restored = await restoreSession();
  assert.equal(restored, null);
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), 'refresh-rotated');
});

test('transient getMe() 5xx failure after successful refresh preserves persisted refresh token', async () => {
  const { store, module } = createMockSecureStore({
    [SECURE_STORAGE_KEYS.refreshToken]: 'refresh-valid',
  });
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/refresh')) {
      return jsonResponse({
        access_token: 'access-rotated-2',
        refresh_token: 'refresh-rotated-2',
        token_type: 'bearer',
        expires_in: 900,
        user: SAMPLE_USER,
      });
    }
    if (url.endsWith('/api/v1/users/me')) {
      return jsonResponse({ detail: 'Internal error' }, 503);
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  const restored = await restoreSession();
  assert.equal(restored, null);
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), 'refresh-rotated-2');
});

test('invalid authentication response (401/403) during getMe() restoration clears credentials', async () => {
  const { store, module } = createMockSecureStore({
    [SECURE_STORAGE_KEYS.refreshToken]: 'refresh-valid',
  });
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/refresh')) {
      return jsonResponse({
        access_token: 'access-revoked',
        refresh_token: 'refresh-revoked',
        token_type: 'bearer',
        expires_in: 900,
        user: SAMPLE_USER,
      });
    }
    if (url.endsWith('/api/v1/users/me')) {
      return jsonResponse({ detail: 'User disabled' }, 403);
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  const restored = await restoreSession();
  assert.equal(restored, null);
  assert.equal(getAccessTokenInMemory(), null);
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), undefined);
});

test('register persists session and deleteMe clears credentials and emits account_deleted', async () => {
  const { store, module } = createMockSecureStore();
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  const events: AuthEvent[] = [];
  const unsubscribe = onAuthEvent((e) => events.push(e));

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/register')) {
      return jsonResponse(
        {
          access_token: 'access-reg',
          refresh_token: 'refresh-reg',
          token_type: 'bearer',
          expires_in: 900,
          user: SAMPLE_USER,
        },
        201
      );
    }
    if (url.endsWith('/api/v1/users/me') && init?.method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  await register({
    name: 'Ayush',
    email: 'ayush@reclaim.app',
    password: 'password123',
  });
  assert.equal(getAccessTokenInMemory(), 'access-reg');
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), 'refresh-reg');

  await deleteMe();
  assert.equal(getAccessTokenInMemory(), null);
  assert.equal(getCurrentUserInMemory(), null);
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), undefined);
  assert.deepEqual(
    events.map((e) => e.type),
    ['signed_in', 'account_deleted']
  );

  unsubscribe();
});

test('auth event emissions fire for sign-in, session restoration, and sign-out', async () => {
  const { module } = createMockSecureStore();
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  const events: AuthEvent[] = [];
  const unsubscribe = onAuthEvent((e) => events.push(e));

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/login')) {
      return jsonResponse({
        access_token: 'access-ev',
        refresh_token: 'refresh-ev',
        token_type: 'bearer',
        expires_in: 900,
        user: SAMPLE_USER,
      });
    }
    if (url.endsWith('/api/v1/users/me')) {
      return jsonResponse(SAMPLE_USER);
    }
    if (url.endsWith('/api/v1/auth/logout')) {
      return jsonResponse({ message: 'Logged out' });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  await login({ email: 'ayush@reclaim.app', password: 'password123' });
  await restoreSession();
  await logout();

  assert.deepEqual(
    events.map((e) => e.type),
    ['signed_in', 'session_restored', 'signed_out']
  );

  unsubscribe();
});

test('handleAppResume with no available token makes zero network requests', async () => {
  const { module } = createMockSecureStore();
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return jsonResponse({}, 500);
  }) as typeof fetch;

  const user = await handleAppResume();
  assert.equal(user, null);
  assert.equal(fetchCalls, 0);
});
