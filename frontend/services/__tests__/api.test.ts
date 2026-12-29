import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import {
  ApiError,
  apiOriginRequest,
  apiRequest,
  configureApiSessionHooks,
  getInFlightGetRequestCount,
  setNetworkOnlineState,
} from '../api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  setNetworkOnlineState(true);
  configureApiSessionHooks({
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
      return jsonResponse(
        { detail: { code: 'ai_service_unavailable', message: 'Busy' } },
        503
      );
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
        err instanceof ApiError &&
        err.code === 'SERVICE_UNAVAILABLE' &&
        err.status === 503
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

  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return jsonResponse({ detail: 'Not found' }, 404);
  }) as typeof fetch;

  await assert.rejects(() => apiRequest('/situations/missing'));
  assert.equal(getInFlightGetRequestCount(), 0);

  await assert.rejects(() => apiRequest('/situations/missing'));
  assert.equal(fetchCalls, 3);
});

test('GET deduplication keeps different query params and custom headers independent', async () => {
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

  const pQueryA = apiRequest('/situations?status=active');
  const pQueryB = apiRequest('/situations?status=resolved');
  const pHeader = apiRequest('/situations?status=active', {
    headers: { 'X-Client-View': 'compact' },
  });

  assert.equal(getInFlightGetRequestCount(), 3);
  releaseAll();
  await Promise.all([pQueryA, pQueryB, pHeader]);
  assert.equal(fetchCalls, 3);
  assert.equal(getInFlightGetRequestCount(), 0);
});

test('401 from BFF proxy invokes onSessionExpired and throws UNAUTHORIZED', async () => {
  let expiredEvents = 0;
  configureApiSessionHooks({
    onSessionExpired: () => {
      expiredEvents += 1;
    },
  });

  globalThis.fetch = (async () =>
    jsonResponse({ detail: 'Session expired' }, 401)) as typeof fetch;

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

test('apiOriginRequest hits same-origin BFF auth route and sends same-origin credentials', async () => {
  let seenUrl = '';
  let seenCredentials: RequestCredentials | undefined;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seenUrl = String(input);
    seenCredentials = init?.credentials;
    return jsonResponse({ authenticated: true });
  }) as typeof fetch;

  const res = await apiOriginRequest<{ authenticated: boolean }>('/api/auth/me');
  assert.equal(res.authenticated, true);
  assert.equal(seenUrl, '/api/auth/me');
  assert.equal(seenCredentials, 'same-origin');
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

test('cancelled request never triggers onSessionExpired', async () => {
  let expiredEvents = 0;
  configureApiSessionHooks({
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
  assert.equal(expiredEvents, 0);
});
