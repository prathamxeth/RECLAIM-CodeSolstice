import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import {
  ApiError,
  apiOriginRequest,
  apiRequest,
  configureApiAuthHooks,
  getInFlightGetRequestCount,
  setNetworkOnlineState,
} from '../api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

let currentToken: string | null = null;

beforeEach(() => {
  currentToken = null;
  setNetworkOnlineState(true);
  configureApiAuthHooks({
    getAccessToken: () => currentToken,
    refreshAccessToken: async () => null,
    onSessionExpired: () => {},
  });
});

test('request timeout maps to TIMEOUT ApiError with status 408', async () => {
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener(
        'abort',
        () => {
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        },
        { once: true }
      );
    })) as typeof fetch;

  await assert.rejects(
    () => apiRequest('/situations', { timeoutMs: 15, maxRetries: 0 }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.code === 'TIMEOUT' &&
      err.status === 408 &&
      err.retryable === true
  );
  assert.equal(getInFlightGetRequestCount(), 0);
});

test('external AbortSignal cancellation maps to CANCELLED and is never retried', async () => {
  let fetchCalls = 0;
  const controller = new AbortController();

  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
    fetchCalls += 1;
    return new Promise((_resolve, reject) => {
      init?.signal?.addEventListener(
        'abort',
        () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        },
        { once: true }
      );
      controller.abort();
    });
  }) as typeof fetch;

  await assert.rejects(
    () => apiRequest('/situations', { signal: controller.signal, maxRetries: 2 }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.code === 'CANCELLED' &&
      err.retryable === false
  );
  assert.equal(fetchCalls, 1);
});

test('offline fast-fail throws OFFLINE without calling fetch, and does not corrupt active request', async () => {
  let fetchCalls = 0;
  setNetworkOnlineState(false);

  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return jsonResponse({ ok: true });
  }) as typeof fetch;

  await assert.rejects(
    () => apiRequest('/situations'),
    (err: unknown) => err instanceof ApiError && err.code === 'OFFLINE'
  );
  assert.equal(fetchCalls, 0);

  // Active in-flight request completes cleanly if offline state flips mid-flight
  setNetworkOnlineState(true);
  let resolveFetch!: (res: Response) => void;
  globalThis.fetch = (() =>
    new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    })) as typeof fetch;

  const inflight = apiRequest<{ ok: boolean }>('/situations');
  setNetworkOnlineState(false);
  resolveFetch(jsonResponse({ ok: true }));
  assert.deepEqual(await inflight, { ok: true });
});

test('eligible GET requests retry on 503 and succeed without retrying mutations', async () => {
  let getCalls = 0;
  globalThis.fetch = (async () => {
    getCalls += 1;
    if (getCalls === 1) {
      return jsonResponse({ detail: { code: 'ai_service_unavailable', message: 'Busy' } }, 503);
    }
    return jsonResponse({ items: [1] });
  }) as typeof fetch;

  const res = await apiRequest<{ items: number[] }>('/situations', { maxRetries: 1 });
  assert.deepEqual(res, { items: [1] });
  assert.equal(getCalls, 2);

  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE'] as const) {
    let mutationCalls = 0;
    globalThis.fetch = (async () => {
      mutationCalls += 1;
      return jsonResponse({ detail: 'Server error' }, 503);
    }) as typeof fetch;

    await assert.rejects(
      () => apiRequest('/situations', { method, body: { title: 'Test' } }),
      (err: unknown) =>
        err instanceof ApiError && err.code === 'SERVICE_UNAVAILABLE' && err.status === 503
    );
    assert.equal(mutationCalls, 1);
  }
});

test('concurrent identical GET requests deduplicate and clean up after completion or failure', async () => {
  let fetchCalls = 0;
  let resolveFirst!: (res: Response) => void;

  globalThis.fetch = (() => {
    fetchCalls += 1;
    return new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });
  }) as typeof fetch;

  const p1 = apiRequest<{ id: number }>('/situations?status=active');
  const p2 = apiRequest<{ id: number }>('/situations?status=active');
  assert.equal(getInFlightGetRequestCount(), 1);

  resolveFirst(jsonResponse({ id: 42 }));
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual(r1, { id: 42 });
  assert.deepEqual(r2, { id: 42 });
  assert.equal(fetchCalls, 1);
  assert.equal(getInFlightGetRequestCount(), 0);

  // Failed GET must also clean up so next call retries fresh
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return jsonResponse({ detail: 'Not found' }, 404);
  }) as typeof fetch;

  await assert.rejects(() => apiRequest('/situations/missing'));
  assert.equal(getInFlightGetRequestCount(), 0);

  await assert.rejects(() => apiRequest('/situations/missing'));
  assert.equal(fetchCalls, 3);
});

test('GET deduplication keeps different query params, headers, and auth tokens independent', async () => {
  let fetchCalls = 0;
  let releaseAll!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseAll = resolve;
  });

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetchCalls += 1;
    await gate;
    return jsonResponse({ url: String(input), call: fetchCalls });
  }) as typeof fetch;

  currentToken = 'user-token-a';
  const pQueryA = apiRequest('/situations?status=active');
  const pQueryB = apiRequest('/situations?status=resolved');
  const pHeader = apiRequest('/situations?status=active', {
    headers: { 'X-Client-View': 'compact' },
  });

  currentToken = 'user-token-b';
  const pUserB = apiRequest('/situations?status=active');

  assert.equal(getInFlightGetRequestCount(), 4);
  releaseAll();
  await Promise.all([pQueryA, pQueryB, pHeader, pUserB]);
  assert.equal(fetchCalls, 4);
  assert.equal(getInFlightGetRequestCount(), 0);
});

test('concurrent 401 responses share one refresh call and failed refresh triggers session expiration', async () => {
  currentToken = 'expired-token';
  let refreshCalls = 0;
  let expiredEvents = 0;

  configureApiAuthHooks({
    getAccessToken: () => currentToken,
    refreshAccessToken: async () => {
      refreshCalls += 1;
      currentToken = 'fresh-token';
      return currentToken;
    },
    onSessionExpired: () => {
      expiredEvents += 1;
    },
  });

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const auth = (init?.headers as Record<string, string>)?.Authorization;
    if (auth === 'Bearer fresh-token') {
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ detail: 'Unauthorized' }, 401);
  }) as typeof fetch;

  const [a, b] = await Promise.all([
    apiRequest<{ ok: boolean }>('/situations'),
    apiRequest<{ ok: boolean }>('/dashboard'),
  ]);
  assert.deepEqual(a, { ok: true });
  assert.deepEqual(b, { ok: true });
  assert.equal(refreshCalls, 1);
  assert.equal(expiredEvents, 0);

  // Now simulate refresh failure -> onSessionExpired fires
  configureApiAuthHooks({
    getAccessToken: () => 'still-expired',
    refreshAccessToken: async () => null,
    onSessionExpired: () => {
      expiredEvents += 1;
    },
  });

  globalThis.fetch = (async () =>
    jsonResponse({ detail: 'Unauthorized' }, 401)) as typeof fetch;

  await assert.rejects(
    () => apiRequest('/situations'),
    (err: unknown) => err instanceof ApiError && err.code === 'UNAUTHORIZED'
  );
  assert.equal(expiredEvents, 1);
});

test('external AbortSignal cancellation during retry backoff rejects immediately without second fetch', async () => {
  let fetchCalls = 0;
  const controller = new AbortController();

  globalThis.fetch = (async () => {
    fetchCalls += 1;
    // Schedule abort shortly after first 503 enters retry sleep(400ms)
    queueMicrotask(() => controller.abort());
    return jsonResponse({ detail: 'Temporary error' }, 503);
  }) as typeof fetch;

  await assert.rejects(
    () => apiRequest('/situations', { signal: controller.signal, maxRetries: 2 }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.code === 'CANCELLED' &&
      err.retryable === false
  );
  assert.equal(fetchCalls, 1);
  assert.equal(getInFlightGetRequestCount(), 0);
});

test('GET request receiving HTTP 429 does not retry', async () => {
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return jsonResponse({ detail: 'Too many requests' }, 429);
  }) as typeof fetch;

  await assert.rejects(
    () => apiRequest('/situations', { maxRetries: 2 }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.code === 'RATE_LIMITED' &&
      err.status === 429 &&
      err.retryable === true
  );
  assert.equal(fetchCalls, 1);
  assert.equal(getInFlightGetRequestCount(), 0);
});

test('invalid non-JSON 200 response body maps to INVALID_PAYLOAD', async () => {
  globalThis.fetch = (async () =>
    new Response('not-valid-json', {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    })) as typeof fetch;

  await assert.rejects(
    () => apiRequest('/situations', { maxRetries: 0 }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.code === 'INVALID_PAYLOAD' &&
      err.status === 200 &&
      err.retryable === false
  );
});

test('apiOriginRequest hits root origin without auth and skipAuthRefresh skips refresh on 401', async () => {
  currentToken = 'active-token';
  let refreshCalls = 0;
  let expiredEvents = 0;
  let seenHealthUrl = '';
  let seenHealthAuth: string | undefined;

  configureApiAuthHooks({
    getAccessToken: () => currentToken,
    refreshAccessToken: async () => {
      refreshCalls += 1;
      return 'new-token';
    },
    onSessionExpired: () => {
      expiredEvents += 1;
    },
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/health')) {
      seenHealthUrl = url;
      seenHealthAuth = (init?.headers as Record<string, string>)?.Authorization;
      return jsonResponse({
        status: 'ok',
        service: 'RECLAIM — CodeSolstice API',
        environment: 'development',
      });
    }
    return jsonResponse({ detail: 'Unauthorized' }, 401);
  }) as typeof fetch;

  const health = await apiOriginRequest<{ status: string }>('/health');
  assert.equal(health.status, 'ok');
  assert.equal(seenHealthUrl, 'http://localhost:8000/health');
  assert.equal(seenHealthAuth, undefined);

  await assert.rejects(
    () => apiRequest('/users/me', { skipAuthRefresh: true }),
    (err: unknown) => err instanceof ApiError && err.status === 401
  );
  assert.equal(refreshCalls, 0);
  assert.equal(expiredEvents, 0);
});

test('correlation X-Request-ID is sent and propagated to ApiError.requestId', async () => {
  let sentRequestId: string | undefined;

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const headers = init?.headers as Record<string, string> | undefined;
    sentRequestId = headers?.['X-Request-ID'];
    return new Response(
      JSON.stringify({
        detail: {
          code: 'internal_server_error',
          message: 'An unexpected internal error occurred.',
          request_id: sentRequestId,
        },
      }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': sentRequestId ?? '',
        },
      }
    );
  }) as typeof fetch;

  await assert.rejects(
    () => apiRequest('/situations', { maxRetries: 0 }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.status === 500 &&
      typeof sentRequestId === 'string' &&
      sentRequestId.length >= 8 &&
      err.requestId === sentRequestId
  );
});

test('cancelled request never triggers refreshAccessToken or onSessionExpired', async () => {
  currentToken = 'active-token';
  let refreshCalls = 0;
  let expiredEvents = 0;

  configureApiAuthHooks({
    getAccessToken: () => currentToken,
    refreshAccessToken: async () => {
      refreshCalls += 1;
      return 'new-token';
    },
    onSessionExpired: () => {
      expiredEvents += 1;
    },
  });

  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    () => apiRequest('/situations', { signal: controller.signal }),
    (err: unknown) => err instanceof ApiError && err.code === 'CANCELLED'
  );
  assert.equal(refreshCalls, 0);
  assert.equal(expiredEvents, 0);
});
