import assert from 'node:assert/strict';
import Module from 'node:module';
import path from 'node:path';
import test, { beforeEach } from 'node:test';
import { NextRequest } from 'next/server';

const cookieState: Record<string, string | undefined> = {};
const compiledFrontendRoot = path.resolve(__dirname, '../..');

const originalLoad = (Module as unknown as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
})._load;

(Module as unknown as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
})._load = function patchedLoad(request: string, parent: unknown, isMain: boolean) {
  if (request === 'next/headers') {
    return {
      cookies: async () => ({
        get: (name: string) =>
          cookieState[name] ? { name, value: cookieState[name] } : undefined,
      }),
    };
  }
  if (request.startsWith('@/')) {
    return originalLoad.call(
      this,
      path.join(compiledFrontendRoot, request.slice(2)),
      parent,
      isMain
    );
  }
  return originalLoad.call(this, request, parent, isMain);
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const transcribeRoute = require('../../app/api/voice/transcribe/route') as typeof import('../../app/api/voice/transcribe/route');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const synthesizeRoute = require('../../app/api/voice/synthesize/route') as typeof import('../../app/api/voice/synthesize/route');

beforeEach(() => {
  cookieState.reclaim_access = 'access-1';
  cookieState.reclaim_refresh = 'refresh-1';
});

test('Voice BFF transcribe forwards multipart FormData, cookies, X-Request-ID, and refreshes on 401', async () => {
  const calls: Array<{ url: string; auth?: string; reqId?: string; body: unknown }> = [];
  let attempt = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    calls.push({
      url,
      auth: headers.get('Authorization') ?? undefined,
      reqId: headers.get('X-Request-ID') ?? undefined,
      body: init?.body,
    });

    if (url.endsWith('/api/v1/auth/refresh')) {
      return new Response(
        JSON.stringify({ access_token: 'access-2', refresh_token: 'refresh-2' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    attempt += 1;
    if (attempt === 1) {
      return new Response(JSON.stringify({ detail: 'expired' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({ transcript: 'Hello metro', detected_language: 'en-IN' }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': 'voice-req-99',
        },
      }
    );
  }) as typeof fetch;

  const form = new FormData();
  form.append('audio', new Blob(['RIFFdemo'], { type: 'audio/wav' }), 'note.wav');
  form.append('language_code', 'en-IN');

  const req = new NextRequest('http://localhost:3000/api/voice/transcribe', {
    method: 'POST',
    headers: {
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
      'X-Request-ID': 'voice-req-99',
    },
    body: form,
  });

  const res = await transcribeRoute.POST(req);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Request-ID'), 'voice-req-99');
  const json = (await res.json()) as { transcript: string; detected_language: string };
  assert.equal(json.transcript, 'Hello metro');
  assert.equal(calls.length, 3);
  assert.ok(calls[0].body instanceof FormData);
  assert.equal(calls[2].auth, 'Bearer access-2');
  const setCookie = res.headers.get('set-cookie') ?? '';
  assert.ok(setCookie.includes('reclaim_access=access-2'));
  assert.ok(setCookie.includes('reclaim_refresh=refresh-2'));
});

test('Voice BFF synthesize preserves binary WAV bytes, Content-Type, and typed errors', async () => {
  const sampleWav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x01, 0x02]);

  globalThis.fetch = (async () =>
    new Response(sampleWav, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'X-Request-ID': 'tts-req-42',
      },
    })) as typeof fetch;

  const req = new NextRequest('http://localhost:3000/api/voice/synthesize', {
    method: 'POST',
    headers: {
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
      'Content-Type': 'application/json',
      'X-Request-ID': 'tts-req-42',
    },
    body: JSON.stringify({ text: 'Namaste', language_code: 'hi-IN' }),
  });

  const res = await synthesizeRoute.POST(req);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Type'), 'audio/wav');
  assert.equal(res.headers.get('X-Request-ID'), 'tts-req-42');
  const buf = new Uint8Array(await res.arrayBuffer());
  assert.deepEqual(Array.from(buf), Array.from(sampleWav));
});

test('Voice BFF returns 401 without cookies and handles AbortSignal cancellation', async () => {
  cookieState.reclaim_access = undefined;
  cookieState.reclaim_refresh = undefined;

  const unauthReq = new NextRequest('http://localhost:3000/api/voice/synthesize', {
    method: 'POST',
    headers: {
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: 'Test', language_code: 'en-IN' }),
  });
  const unauthRes = await synthesizeRoute.POST(unauthReq);
  assert.equal(unauthRes.status, 401);

  cookieState.reclaim_access = 'access-1';
  const abortController = new AbortController();
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    abortController.abort();
    assert.ok(init?.signal?.aborted);
    throw new DOMException('Aborted', 'AbortError');
  }) as typeof fetch;

  const cancelReq = new NextRequest('http://localhost:3000/api/voice/synthesize', {
    method: 'POST',
    headers: {
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: 'Test', language_code: 'en-IN' }),
    signal: abortController.signal,
  });
  const cancelRes = await synthesizeRoute.POST(cancelReq);
  assert.equal(cancelRes.status, 499);
  const cancelJson = (await cancelRes.json()) as { detail: { code: string } };
  assert.equal(cancelJson.detail.code, 'client_cancelled');
});

test('Voice BFF synthesize forwards Retry-After on upstream 429 rate limits', async () => {
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        detail: {
          code: 'voice_provider_rate_limited',
          message: 'Rate limit reached',
          recoverable: true,
        },
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': '45',
          'X-Request-ID': 'tts-429-req',
        },
      }
    )) as typeof fetch;

  const req = new NextRequest('http://localhost:3000/api/voice/synthesize', {
    method: 'POST',
    headers: {
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
      'Content-Type': 'application/json',
      'X-Request-ID': 'tts-429-req',
    },
    body: JSON.stringify({ text: 'Namaste', language_code: 'hi-IN' }),
  });

  const res = await synthesizeRoute.POST(req);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '45');
  assert.equal(res.headers.get('X-Request-ID'), 'tts-429-req');
});

test('Voice BFF synthesize uses 100s timeout for >2500-char TTS, 35s for short TTS, and cancels upstream on disconnect', async () => {
  const scheduledTimeouts: number[] = [];
  const origSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = ((fn: (...args: unknown[]) => void, delay?: number, ...args: unknown[]) => {
    if (typeof delay === 'number' && delay >= 30_000) {
      scheduledTimeouts.push(delay);
    }
    return origSetTimeout(fn, delay, ...args);
  }) as typeof setTimeout;

  try {
    globalThis.fetch = (async () =>
      new Response(new Uint8Array([0x52, 0x49, 0x46, 0x46]), {
        status: 200,
        headers: { 'Content-Type': 'audio/wav' },
      })) as typeof fetch;

    const shortReq = new NextRequest('http://localhost:3000/api/voice/synthesize', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:3000',
        host: 'localhost:3000',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: 'Short text.', language_code: 'en-IN' }),
    });
    assert.equal((await synthesizeRoute.POST(shortReq)).status, 200);

    const longReq = new NextRequest('http://localhost:3000/api/voice/synthesize', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:3000',
        host: 'localhost:3000',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: 'Take a calm breath. '.repeat(150), language_code: 'en-IN' }),
    });
    assert.equal((await synthesizeRoute.POST(longReq)).status, 200);
    assert.deepEqual(scheduledTimeouts, [35_000, 100_000]);

    // Client disconnect cancels upstream fetch signal on long TTS
    const disconnectCtrl = new AbortController();
    let upstreamSignalAborted = false;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      disconnectCtrl.abort();
      upstreamSignalAborted = Boolean(init?.signal?.aborted);
      throw new DOMException('Client disconnected', 'AbortError');
    }) as typeof fetch;

    const abortReq = new NextRequest('http://localhost:3000/api/voice/synthesize', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:3000',
        host: 'localhost:3000',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: 'Take a calm breath. '.repeat(150), language_code: 'en-IN' }),
      signal: disconnectCtrl.signal,
    });
    const abortRes = await synthesizeRoute.POST(abortReq);
    assert.equal(abortRes.status, 499);
    assert.equal(upstreamSignalAborted, true);
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
});
