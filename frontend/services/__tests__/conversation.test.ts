import assert from 'node:assert/strict';
import Module from 'node:module';
import path from 'node:path';
import test, { beforeEach } from 'node:test';
import { NextRequest } from 'next/server';

import {
  createConversationIdempotencyKey,
  listConversationMessages,
  resolveLogicalTurnState,
  sendConversationMessage,
} from '../conversation';
import { ApiError, setNetworkOnlineState } from '../api';
import { submitCheckIn } from '../checkins';
import { replanRecovery, updateActionStatusOptimistic } from '../recovery';
import { resolveSituation, updateSituation } from '../situations';
import { synthesizeSpeech, transcribeAudio } from '../../lib/voiceApi';

const cookieState: Record<string, string | undefined> = {};
const compiledRoot = path.resolve(__dirname, '../..');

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
    return originalLoad.call(this, path.join(compiledRoot, request.slice(2)), parent, isMain);
  }
  return originalLoad.call(this, request, parent, isMain);
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const proxyRoute = require('../../app/api/proxy/[...path]/route') as typeof import('../../app/api/proxy/[...path]/route');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const authMeRoute = require('../../app/api/auth/me/route') as typeof import('../../app/api/auth/me/route');

function jsonRes(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

const SIT_ID = '11111111-1111-1111-1111-111111111111';
const ACT_ID = '22222222-2222-2222-2222-222222222222';
const PLAN_ID = '33333333-3333-3333-3333-333333333333';

beforeEach(() => {
  setNetworkOnlineState(true);
  cookieState.reclaim_access = 'access-1';
  cookieState.reclaim_refresh = 'refresh-1';
});

test('Conversation history pagination preserves chronological order and bounded limit', async () => {
  let requestedUrl = '';
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedUrl = String(input);
    return jsonRes([
      {
        id: 'm1',
        situation_id: SIT_ID,
        role: 'user',
        content: 'My laptop crashed',
        language_code: 'en-IN',
        sources: [],
        milestone_action_id: null,
        plan_id: PLAN_ID,
        clarification: null,
        suggested_next_milestone: null,
        plan_update_recommended: false,
        resolution_confirmation_requested: false,
        created_at: '2026-12-30T10:00:00Z',
      },
      {
        id: 'm2',
        situation_id: SIT_ID,
        role: 'assistant',
        content: 'Check cloud backups first.',
        language_code: 'en-IN',
        sources: [
          {
            source_id: 'src-1',
            title: 'Cloud Recovery Guide',
            url: 'https://example.org/cloud',
            snippet: 'Check OneDrive or Google Drive.',
          },
        ],
        milestone_action_id: ACT_ID,
        plan_id: PLAN_ID,
        clarification: 'Was your file stored locally or in OneDrive?',
        suggested_next_milestone: 'Check OneDrive',
        plan_update_recommended: false,
        resolution_confirmation_requested: false,
        created_at: '2026-12-30T10:00:02Z',
      },
    ]);
  }) as typeof fetch;

  const history = await listConversationMessages(SIT_ID, {
    limit: 250,
    after: '2026-12-30T09:59:00Z',
  });
  assert.equal(
    requestedUrl,
    `/api/proxy/situations/${SIT_ID}/messages?limit=100&after=2026-12-30T09%3A59%3A00Z`
  );
  assert.equal(history.length, 2);
  assert.equal(history[0].role, 'user');
  assert.equal(history[1].role, 'assistant');
  assert.equal(history[1].clarification, 'Was your file stored locally or in OneDrive?');
  assert.equal(history[1].sources[0].source_id, 'src-1');
});

test('Conversation turn submission reuses stable idempotency_key on manual retry without auto-retry', async () => {
  const seenKeys: string[] = [];
  let attempt = 0;

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    attempt += 1;
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      content: string;
      idempotency_key: string;
    };
    seenKeys.push(body.idempotency_key);

    if (attempt === 1) {
      return jsonRes({ detail: { code: 'ai_service_unavailable', message: 'Temporary failure' } }, 503);
    }

    return jsonRes(
      {
        user_message: {
          id: 'u1',
          situation_id: SIT_ID,
          role: 'user',
          content: body.content,
          language_code: 'hi-IN',
          sources: [],
          milestone_action_id: ACT_ID,
          plan_id: PLAN_ID,
          clarification: null,
          suggested_next_milestone: null,
          plan_update_recommended: false,
          resolution_confirmation_requested: false,
          created_at: '2026-12-30T10:01:00Z',
        },
        assistant_message: {
          id: 'a1',
          situation_id: SIT_ID,
          role: 'assistant',
          content: 'Aapka plan update ho sakta hai.',
          language_code: 'hi-IN',
          sources: [],
          milestone_action_id: ACT_ID,
          plan_id: PLAN_ID,
          clarification: null,
          suggested_next_milestone: 'Email professor',
          plan_update_recommended: true,
          resolution_confirmation_requested: false,
          created_at: '2026-12-30T10:01:02Z',
        },
        idempotent_replay: attempt > 2,
      },
      201
    );
  }) as typeof fetch;

  const key = createConversationIdempotencyKey();
  // First attempt fails 503 -> must NOT auto-retry POST
  await assert.rejects(
    () =>
      sendConversationMessage(SIT_ID, {
        content: 'Backup mil gaya',
        language_code: 'hi-IN',
        milestone_action_id: ACT_ID,
        idempotency_key: key,
      }),
    (err: unknown) => err instanceof ApiError && err.status === 503
  );
  assert.equal(attempt, 1);

  // Manual retry with same logical key succeeds, then replay returns idempotent_replay: true
  const turn1 = await sendConversationMessage(SIT_ID, {
    content: 'Backup mil gaya',
    language_code: 'hi-IN',
    milestone_action_id: ACT_ID,
    idempotency_key: key,
  });
  const replay = await sendConversationMessage(SIT_ID, {
    content: 'Backup mil gaya',
    language_code: 'hi-IN',
    milestone_action_id: ACT_ID,
    idempotency_key: key,
  });

  assert.equal(turn1.idempotent_replay, false);
  assert.equal(replay.idempotent_replay, true);
  assert.deepEqual(seenKeys, [key, key, key]);
});

test('Milestone updates, replan, check-ins, and post-resolution feedback follow backend contracts', async () => {
  const calls: Array<{ method: string; url: string; body: unknown }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ method, url, body });

    if (url.endsWith(`/actions/${ACT_ID}`)) {
      return jsonRes({ id: ACT_ID, status: 'completed', events: [] });
    }
    if (url.endsWith(`/situations/${SIT_ID}/replan`)) {
      return jsonRes({ id: PLAN_ID, situation_id: SIT_ID, version: 2, summary: 'Updated', actions: [] });
    }
    if (url.endsWith(`/situations/${SIT_ID}/check-ins`)) {
      return jsonRes({ id: 'c1', situation_id: SIT_ID, mood: 'calm', optional_feedback: 'Better', created_at: '2026-12-30T10:02:00Z' });
    }
    return jsonRes({
      id: SIT_ID,
      user_id: 'u1',
      title: 'Laptop',
      description: 'Crashed',
      category: 'tech',
      urgency: 'high',
      status: 'resolved',
      helpfulness_rating: 5,
      resolution_outcome: 'recovered',
      resolution_feedback: 'Very helpful',
      resolution_mood: 'relieved',
      resolved_at: '2026-12-30T10:05:00Z',
      created_at: '2026-12-30T10:00:00Z',
      updated_at: '2026-12-30T10:05:00Z',
      context: null,
      latest_plan: null,
      plans: [],
      check_ins: [],
    });
  }) as typeof fetch;

  await updateActionStatusOptimistic(
    ACT_ID,
    { status: 'completed' },
    { onOptimisticApply: () => {}, onRollback: () => {} }
  );
  await replanRecovery(SIT_ID, { reason: 'Found spare laptop' });
  await submitCheckIn(SIT_ID, { mood: 'calm', optional_feedback: 'Better' });
  const resolved = await resolveSituation(SIT_ID, {
    helpfulness_rating: 5,
    resolution_outcome: 'recovered',
    resolution_feedback: 'Very helpful',
    resolution_mood: 'relieved',
  });
  await updateSituation(SIT_ID, { helpfulness_rating: 5 });

  assert.equal(resolved.status, 'resolved');
  assert.equal(resolved.helpfulness_rating, 5);
  assert.equal(calls.length, 5);
  assert.equal(calls[3].url, `/api/proxy/situations/${SIT_ID}/resolve`);
});

test('Sarvam voice STT (EN/HI/Hinglish) feeds conversational turns and TTS preserves audio', async () => {
  const langs = ['en-IN', 'hi-IN', 'hinglish'];
  for (const lang of langs) {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/voice/transcribe') {
        return jsonRes({ transcript: `Transcript for ${lang}`, detected_language: lang });
      }
      if (url === '/api/voice/synthesize') {
        return new Response(new Uint8Array([0x52, 0x49, 0x46, 0x46]), {
          status: 200,
          headers: { 'Content-Type': 'audio/wav' },
        });
      }
      return jsonRes(
        {
          user_message: { id: 'u1', situation_id: SIT_ID, role: 'user', content: `Transcript for ${lang}`, language_code: lang, sources: [], milestone_action_id: null, plan_id: null, clarification: null, suggested_next_milestone: null, plan_update_recommended: false, resolution_confirmation_requested: false, created_at: '2026-12-30T10:00:00Z' },
          assistant_message: { id: 'a1', situation_id: SIT_ID, role: 'assistant', content: 'Guidance', language_code: lang, sources: [], milestone_action_id: null, plan_id: null, clarification: null, suggested_next_milestone: null, plan_update_recommended: false, resolution_confirmation_requested: false, created_at: '2026-12-30T10:00:01Z' },
          idempotent_replay: false,
        },
        201
      );
    }) as typeof fetch;

    const stt = await transcribeAudio(new Blob(['RIFF'], { type: 'audio/wav' }), lang);
    const turn = await sendConversationMessage(SIT_ID, {
      content: stt.transcript,
      language_code: stt.detected_language,
      idempotency_key: `voice-${lang}`,
    });
    assert.equal(turn.user_message.content, `Transcript for ${lang}`);
    const audio = await synthesizeSpeech({ text: turn.assistant_message.content, language_code: lang });
    assert.equal(audio.size, 4);
  }
});

test('BFF proxy and /api/auth/me enforce CSRF, refresh rotation, X-Request-ID, and cancellation', async () => {
  // Cross-origin CSRF blocked on proxy POST
  const csrfReq = new NextRequest(`http://localhost:3000/api/proxy/situations/${SIT_ID}/messages`, {
    method: 'POST',
    headers: { origin: 'https://evil.example', host: 'localhost:3000', 'X-Request-ID': 'req-csrf-1' },
    body: JSON.stringify({ content: 'Hi' }),
  });
  const csrfRes = await proxyRoute.POST(csrfReq, { params: Promise.resolve({ path: ['situations', SIT_ID, 'messages'] }) });
  assert.equal(csrfRes.status, 403);
  assert.equal(csrfRes.headers.get('X-Request-ID'), 'req-csrf-1');

  // /api/auth/me refreshes expired access token and sets new cookies
  let meCall = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/refresh')) {
      return jsonRes({ access_token: 'access-2', refresh_token: 'refresh-2' });
    }
    meCall += 1;
    if (meCall === 1) return jsonRes({ detail: 'expired' }, 401);
    return jsonRes({ id: 'u1', email: 'test@reclaim.app' });
  }) as typeof fetch;

  const meRes = await authMeRoute.GET();
  assert.equal(meRes.status, 200);
  assert.ok((meRes.headers.get('set-cookie') ?? '').includes('reclaim_access=access-2'));

  // Proxy forwards X-Request-ID on 401 refresh and respects cancellation
  let proxyAttempt = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/refresh')) {
      return jsonRes({ access_token: 'access-3', refresh_token: 'refresh-3' });
    }
    proxyAttempt += 1;
    if (proxyAttempt === 1) return jsonRes({ detail: 'expired' }, 401);
    return jsonRes([], 200, { 'X-Request-ID': 'req-conv-42' });
  }) as typeof fetch;

  const proxyReq = new NextRequest(`http://localhost:3000/api/proxy/situations/${SIT_ID}/messages`, {
    method: 'GET',
    headers: { 'X-Request-ID': 'req-conv-42' },
  });
  const proxyRes = await proxyRoute.GET(proxyReq, { params: Promise.resolve({ path: ['situations', SIT_ID, 'messages'] }) });
  assert.equal(proxyRes.status, 200);
  assert.equal(proxyRes.headers.get('X-Request-ID'), 'req-conv-42');
  assert.ok((proxyRes.headers.get('set-cookie') ?? '').includes('reclaim_access=access-3'));

  // AbortSignal cancellation propagates from sendConversationMessage
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(
    () => sendConversationMessage(SIT_ID, { content: 'Cancel me', idempotency_key: 'k-cancel' }, ctrl.signal),
    (err: unknown) => err instanceof ApiError && err.code === 'CANCELLED'
  );
});

test('11G.7A: 409 idempotency_key_conflict, edited-message new key, concurrent same-key dedupe, and partial resolution', async () => {
  // 1. Editing message rotates idempotency key; unchanged trimmed content reuses same key
  const initialTurn = resolveLogicalTurnState(null, '  Laptop crashed  ');
  const retryTurn = resolveLogicalTurnState(initialTurn, 'Laptop crashed');
  const editedTurn = resolveLogicalTurnState(initialTurn, 'Laptop crashed and lost unsaved draft');
  assert.equal(retryTurn.idempotencyKey, initialTurn.idempotencyKey);
  assert.notEqual(editedTurn.idempotencyKey, initialTurn.idempotencyKey);

  // 2. Concurrent submissions with same (situationId, key, trimmedContent) share 1 fetch call
  let fetchCount = 0;
  let releaseFetch!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseFetch = resolve;
  });

  globalThis.fetch = (async () => {
    fetchCount += 1;
    await gate;
    return jsonRes(
      {
        user_message: { id: 'u-conc', situation_id: SIT_ID, role: 'user', content: 'Laptop crashed', language_code: 'en-IN', sources: [], milestone_action_id: null, plan_id: null, clarification: null, suggested_next_milestone: null, plan_update_recommended: false, resolution_confirmation_requested: false, created_at: '2026-12-30T10:00:00Z' },
        assistant_message: { id: 'a-conc', situation_id: SIT_ID, role: 'assistant', content: 'Check cloud sync.', language_code: 'en-IN', sources: [], milestone_action_id: null, plan_id: null, clarification: null, suggested_next_milestone: null, plan_update_recommended: false, resolution_confirmation_requested: false, created_at: '2026-12-30T10:00:01Z' },
        idempotent_replay: false,
      },
      201
    );
  }) as typeof fetch;

  const p1 = sendConversationMessage(SIT_ID, { content: 'Laptop crashed', idempotency_key: initialTurn.idempotencyKey });
  const p2 = sendConversationMessage(SIT_ID, { content: '  Laptop crashed  ', idempotency_key: initialTurn.idempotencyKey });
  releaseFetch();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(fetchCount, 1);
  assert.equal(r1.assistant_message.id, r2.assistant_message.id);

  // 3. Reusing same key with different content returns 409 CONFLICT (idempotency_key_conflict)
  globalThis.fetch = (async () =>
    jsonRes(
      {
        detail: {
          code: 'idempotency_key_conflict',
          message: 'Idempotency key was already used with different message content.',
        },
      },
      409
    )) as typeof fetch;

  await assert.rejects(
    () =>
      sendConversationMessage(SIT_ID, {
        content: 'Different message content',
        idempotency_key: initialTurn.idempotencyKey,
      }),
    (err: unknown) => err instanceof ApiError && err.status === 409 && err.code === 'CONFLICT'
  );

  // 4. Partially resolved and unresolved outcomes keep situation active
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { resolution_outcome?: string };
    return jsonRes({
      id: SIT_ID,
      user_id: 'u1',
      title: 'Laptop',
      description: 'Crashed',
      category: 'tech',
      urgency: 'high',
      status: 'active',
      helpfulness_rating: 3,
      resolution_outcome: body.resolution_outcome,
      resolution_feedback: 'Still waiting on IT',
      resolution_mood: 'anxious',
      resolved_at: null,
      created_at: '2026-12-30T10:00:00Z',
      updated_at: '2026-12-30T10:10:00Z',
      context: null,
      latest_plan: null,
      plans: [],
      check_ins: [],
    });
  }) as typeof fetch;

  const partial = await resolveSituation(SIT_ID, {
    resolution_outcome: 'partially_resolved',
    helpfulness_rating: 3,
    resolution_feedback: 'Still waiting on IT',
  });
  assert.equal(partial.status, 'active');
  assert.equal(partial.resolved_at, null);

  // 5. Canonical UUID validation rejects fixture IDs locally before fetch
  await assert.rejects(
    () => listConversationMessages('dev-fixture-laptop-crash'),
    (err: unknown) => err instanceof ApiError && err.code === 'VALIDATION_ERROR' && err.status === 422
  );
});
