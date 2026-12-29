import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { analyzeSituation, sendFollowUpQuestion } from '../../lib/recoveryApi';
import { ApiError, configureApiSessionHooks, setNetworkOnlineState } from '../api';
import { getMe, getSession, login, logout, register, updateMe } from '../auth';
import { getCheckIns, submitCheckIn } from '../checkins';
import { getDashboard } from '../dashboard';
import {
  createAction,
  deleteAction,
  generateRecoveryPlan,
  getRecoveryPlan,
  replanRecovery,
  updateActionStatusOptimistic,
} from '../recovery';
import { deleteSituation, getSituation } from '../situations';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const USER = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Ayush',
  email: 'ayush@reclaim.app',
  onboarding_completed: false,
  created_at: '2026-12-28T00:00:00Z',
  updated_at: '2026-12-28T00:00:00Z',
};

const SITUATION_ID = '11111111-1111-1111-1111-111111111111';
const PLAN_ID = '22222222-2222-2222-2222-222222222222';
const ACTION_ID = '33333333-3333-3333-3333-333333333333';

beforeEach(() => {
  setNetworkOnlineState(true);
  configureApiSessionHooks({ onSessionExpired: () => {} });
});

test('Workflow A (BFF): register -> login -> getSession -> getMe/updateMe -> analyzeSituation (with category/urgency) -> getDashboard', async () => {
  const seenPaths: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    const method = init?.method ?? 'GET';
    seenPaths.push(`${method} ${path}`);

    if (path === '/api/auth/register' && method === 'POST') {
      return jsonResponse({ ok: true }, 201);
    }
    if (path === '/api/auth/login' && method === 'POST') {
      return jsonResponse({ ok: true });
    }
    if (path === '/api/auth/me' && method === 'GET') {
      return jsonResponse({ authenticated: true, user: USER });
    }
    if (path === '/api/proxy/users/me' && method === 'GET') {
      return jsonResponse(USER);
    }
    if (path === '/api/proxy/users/me' && method === 'PATCH') {
      return jsonResponse({ ...USER, onboarding_completed: true });
    }
    if (path === '/api/proxy/situations' && method === 'POST') {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.category, 'tech');
      assert.equal(body.urgency, 'high');
      return jsonResponse(
        {
          id: SITUATION_ID,
          user_id: USER.id,
          title: body.title,
          description: body.description,
          category: body.category,
          urgency: body.urgency,
          status: 'active',
          created_at: '2026-12-28T00:00:00Z',
          updated_at: '2026-12-28T00:00:00Z',
          context: null,
          latest_plan: null,
          plans: [],
          check_ins: [],
        },
        201
      );
    }
    if (path === '/api/proxy/dashboard' && method === 'GET') {
      return jsonResponse({
        total_situations: 1,
        active_situations: 1,
        resolved_situations: 0,
        archived_situations: 0,
        total_actions: 0,
        completed_actions: 0,
        in_progress_actions: 0,
        pending_actions: 0,
        blocked_actions: 0,
        skipped_actions: 0,
        overall_progress_percentage: 0,
        recovery_history: [],
      });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  await register({ name: 'Ayush', email: 'ayush@reclaim.app', password: 'password123' });
  await login({ email: 'ayush@reclaim.app', password: 'password123' });
  const session = await getSession();
  assert.equal(session.authenticated, true);

  const me = await getMe();
  assert.equal(me.id, USER.id);
  const updated = await updateMe({ onboarding_completed: true });
  assert.equal(updated.onboarding_completed, true);

  const planResp = await analyzeSituation(
    'My laptop crashed before submission.',
    'tech',
    'high'
  );
  assert.equal(planResp.id, SITUATION_ID);
  assert.equal(planResp.stage, 'ready');

  const dash = await getDashboard();
  assert.equal(dash.total_situations, 1);
  assert.equal(seenPaths.length, 7);
});

test('Workflow B (BFF): Recovery, follow-up replan delegation, optimistic rollback, check-ins, and logout', async () => {
  let actionShouldFail = false;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    const method = init?.method ?? 'GET';

    if (path === `/api/proxy/situations/${SITUATION_ID}/plan` && method === 'POST') {
      return jsonResponse(
        { detail: { code: 'ai_service_unavailable', message: 'AI service unavailable' } },
        503
      );
    }
    if (path === `/api/proxy/situations/${SITUATION_ID}/plan` && method === 'GET') {
      return jsonResponse({
        id: PLAN_ID,
        situation_id: SITUATION_ID,
        version: 1,
        summary: 'Initial plan',
        created_at: '2026-12-28T00:00:00Z',
        actions: [],
      });
    }
    if (path === `/api/proxy/situations/${SITUATION_ID}/follow-up` && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}')) as { question?: string };
      assert.equal(body.question, 'Found another laptop');
      return jsonResponse({
        answer: 'Check CEIR first.',
        sources: [
          {
            title: 'CEIR Portal',
            url: 'https://ceir.sancharsaathi.gov.in/',
            snippet: 'Block IMEI immediately.',
          },
          {
            title: 'Unsafe source',
            url: 'javascript:alert(1)',
            excerpt: 'Should be filtered',
          },
        ],
      });
    }
    if (path === `/api/proxy/situations/${SITUATION_ID}/replan` && method === 'POST') {
      return jsonResponse({
        id: PLAN_ID,
        situation_id: SITUATION_ID,
        version: 2,
        summary: 'Replanned guidance',
        created_at: '2026-12-28T00:00:00Z',
        actions: [],
      });
    }
    if (path === `/api/proxy/situations/${SITUATION_ID}/actions` && method === 'POST') {
      return jsonResponse({
        id: ACTION_ID,
        plan_id: PLAN_ID,
        title: 'Check cloud',
        description: '',
        priority: 'high',
        status: 'pending',
        position: 0,
        blocked_reason: null,
        completed_at: null,
        created_at: '2026-12-28T00:00:00Z',
        events: [],
      });
    }
    if (path === `/api/proxy/actions/${ACTION_ID}` && method === 'PATCH') {
      if (actionShouldFail) {
        return jsonResponse({ detail: 'Server error' }, 500);
      }
      return jsonResponse({
        id: ACTION_ID,
        plan_id: PLAN_ID,
        title: 'Check cloud',
        description: '',
        priority: 'high',
        status: 'completed',
        position: 0,
        blocked_reason: null,
        completed_at: '2026-12-28T00:05:00Z',
        created_at: '2026-12-28T00:00:00Z',
        events: [],
      });
    }
    if (path === `/api/proxy/situations/${SITUATION_ID}/check-ins` && method === 'POST') {
      return jsonResponse({
        id: '55555555-5555-5555-5555-555555555555',
        situation_id: SITUATION_ID,
        mood: 'steady',
        optional_feedback: null,
        created_at: '2026-12-28T00:05:00Z',
      });
    }
    if (path === `/api/proxy/situations/${SITUATION_ID}/check-ins` && method === 'GET') {
      return jsonResponse([
        {
          id: '55555555-5555-5555-5555-555555555555',
          situation_id: SITUATION_ID,
          mood: 'steady',
          optional_feedback: null,
          created_at: '2026-12-28T00:05:00Z',
        },
      ]);
    }
    if (path === `/api/proxy/situations/${SITUATION_ID}` && method === 'GET') {
      return jsonResponse({
        id: SITUATION_ID,
        user_id: USER.id,
        title: 'Laptop crashed',
        description: 'Desc',
        category: 'tech',
        urgency: 'high',
        status: 'active',
        created_at: '2026-12-28T00:00:00Z',
        updated_at: '2026-12-28T00:00:00Z',
        context: null,
        latest_plan: null,
        plans: [],
        check_ins: [],
      });
    }
    if (
      (path === `/api/proxy/actions/${ACTION_ID}` ||
        path === `/api/proxy/situations/${SITUATION_ID}`) &&
      method === 'DELETE'
    ) {
      return new Response(null, { status: 204 });
    }
    if (path === '/api/auth/logout' && method === 'POST') {
      return jsonResponse({ ok: true });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  await assert.rejects(
    () => generateRecoveryPlan(SITUATION_ID),
    (err: unknown) => err instanceof ApiError && err.code === 'SERVICE_UNAVAILABLE'
  );

  const plan = await getRecoveryPlan(SITUATION_ID);
  assert.equal(plan.version, 1);

  const followUp = await sendFollowUpQuestion(SITUATION_ID, 'Found another laptop');
  assert.equal(followUp.answer, 'Check CEIR first.');
  assert.equal(followUp.sources?.length, 1);
  assert.equal(followUp.sources?.[0]?.url, 'https://ceir.sancharsaathi.gov.in/');
  assert.equal(followUp.sources?.[0]?.excerpt, 'Block IMEI immediately.');
  assert.equal(followUp.sources?.[0]?.snippet, 'Block IMEI immediately.');

  const replanned = await replanRecovery(SITUATION_ID, { reason: 'Found another laptop' });
  assert.equal(replanned.summary, 'Replanned guidance');

  await createAction(SITUATION_ID, { title: 'Check cloud', priority: 'high' });

  let status = 'pending';
  actionShouldFail = true;
  await assert.rejects(() =>
    updateActionStatusOptimistic(
      ACTION_ID,
      { status: 'completed' },
      {
        onOptimisticApply: () => {
          status = 'completed';
        },
        onRollback: () => {
          status = 'pending';
        },
      }
    )
  );
  assert.equal(status, 'pending');

  await submitCheckIn(SITUATION_ID, { mood: 'steady' });
  const checkIns = await getCheckIns(SITUATION_ID);
  assert.equal(checkIns.length, 1);

  const detail = await getSituation(SITUATION_ID);
  assert.equal(detail.id, SITUATION_ID);

  await deleteAction(ACTION_ID);
  await deleteSituation(SITUATION_ID);
  const out = await logout();
  assert.equal(out.ok, true);
});
