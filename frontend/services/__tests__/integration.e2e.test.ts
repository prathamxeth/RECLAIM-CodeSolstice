import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { SECURE_STORAGE_KEYS } from '../../constants/api';
import { ApiError, setNetworkOnlineState } from '../api';
import {
  clearLocalCredentials,
  configureAuthStorage,
  createExpoSecureStoreAdapter,
  getAccessTokenInMemory,
  login,
  logout,
  onAuthEvent,
  register,
  restoreSession,
  updateMe,
  getMe,
  type AuthEvent,
  type ExpoSecureStoreLike,
} from '../auth';
import { getCheckIns, submitCheckIn } from '../checkins';
import { checkBackendHealth, getDashboard } from '../dashboard';
import {
  createAction,
  deleteAction,
  generateRecoveryPlan,
  getRecoveryPlan,
  replanRecovery,
  updateActionStatusOptimistic,
} from '../recovery';
import {
  createSituation,
  deleteSituation,
  getSituation,
  getSituations,
  saveSituationContext,
  updateSituation,
} from '../situations';

function createMockSecureStore(): {
  store: Map<string, string>;
  module: ExpoSecureStoreLike;
} {
  const store = new Map<string, string>();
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

beforeEach(async () => {
  setNetworkOnlineState(true);
  const { module } = createMockSecureStore();
  configureAuthStorage(createExpoSecureStoreAdapter(module));
  await clearLocalCredentials();
});

test('Workflow A: New user register -> login -> getMe/updateMe -> createSituation -> getDashboard', async () => {
  const calls: Array<{ method: string; path: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    calls.push({ method, path: url.pathname });

    if (url.pathname === '/api/v1/auth/register' && method === 'POST') {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.name, 'Ayush');
      return jsonResponse(
        {
          access_token: 'access-a1',
          refresh_token: 'refresh-a1',
          token_type: 'bearer',
          expires_in: 900,
          user: USER,
        },
        201
      );
    }
    if (url.pathname === '/api/v1/auth/login' && method === 'POST') {
      return jsonResponse({
        access_token: 'access-a2',
        refresh_token: 'refresh-a2',
        token_type: 'bearer',
        expires_in: 900,
        user: USER,
      });
    }
    if (url.pathname === '/api/v1/users/me' && method === 'GET') {
      return jsonResponse(USER);
    }
    if (url.pathname === '/api/v1/users/me' && method === 'PATCH') {
      return jsonResponse({ ...USER, onboarding_completed: true });
    }
    if (url.pathname === '/api/v1/situations' && method === 'POST') {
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
    if (url.pathname === '/api/v1/dashboard' && method === 'GET') {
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
  const me = await getMe();
  assert.equal(me.id, USER.id);

  const updatedMe = await updateMe({ onboarding_completed: true });
  assert.equal(updatedMe.onboarding_completed, true);

  const situation = await createSituation({
    title: 'Laptop crashed',
    description: 'Assignment due tonight',
    category: 'tech',
    urgency: 'high',
  });
  assert.equal(situation.id, SITUATION_ID);

  const dashboard = await getDashboard();
  assert.equal(dashboard.total_situations, 1);
  assert.equal(calls.length, 6);
});

test('Workflow B: Returning user restoreSession -> authenticated fetch -> 401 single refresh -> retry', async () => {
  const { store, module } = createMockSecureStore();
  store.set(SECURE_STORAGE_KEYS.refreshToken, 'refresh-b1');
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  let refreshCount = 0;
  let currentValidAccess = 'access-b1';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const auth = (init?.headers as Record<string, string>)?.Authorization;

    if (url.pathname === '/api/v1/auth/refresh') {
      refreshCount += 1;
      currentValidAccess = `access-b${refreshCount + 1}`;
      return jsonResponse({
        access_token: currentValidAccess,
        refresh_token: `refresh-b${refreshCount + 1}`,
        token_type: 'bearer',
        expires_in: 900,
        user: USER,
      });
    }
    if (url.pathname === '/api/v1/users/me') {
      return auth === `Bearer ${currentValidAccess}`
        ? jsonResponse(USER)
        : jsonResponse({ detail: 'Expired' }, 401);
    }
    if (url.pathname === '/api/v1/situations') {
      // Simulate token expiry on first call to trigger 401 -> refresh -> retry
      if (auth === 'Bearer access-b2') {
        return jsonResponse({ detail: 'Token expired' }, 401);
      }
      return jsonResponse([
        {
          id: SITUATION_ID,
          title: 'Laptop crashed',
          category: 'tech',
          urgency: 'high',
          status: 'active',
          created_at: '2026-12-28T00:00:00Z',
          updated_at: '2026-12-28T00:00:00Z',
        },
      ]);
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  const restored = await restoreSession();
  assert.equal(restored?.email, USER.email);
  assert.equal(getAccessTokenInMemory(), 'access-b2');

  const situations = await getSituations();
  assert.equal(situations.length, 1);
  assert.equal(refreshCount, 2);
  assert.equal(getAccessTokenInMemory(), 'access-b3');
});

test('Workflow C: Recovery workflow handles 503 AI boundary, plan/replan, optimistic action rollback, and 204 deletes', async () => {
  let aiConfigured = false;
  let actionPatchShouldFail = false;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';

    if (url.pathname === `/api/v1/situations/${SITUATION_ID}/context` && method === 'PUT') {
      return jsonResponse({
        id: '44444444-4444-4444-4444-444444444444',
        situation_id: SITUATION_ID,
        available_resources: ['Phone'],
        constraints: ['Low battery'],
        clarification_answers: {},
        deadline: null,
      });
    }
    if (url.pathname === `/api/v1/situations/${SITUATION_ID}/plan` && method === 'POST') {
      if (!aiConfigured) {
        return jsonResponse(
          { detail: { code: 'ai_service_unavailable', message: 'AI service is not configured.' } },
          503
        );
      }
      return jsonResponse(
        {
          id: PLAN_ID,
          situation_id: SITUATION_ID,
          version: 1,
          summary: 'Check cloud storage first.',
          created_at: '2026-12-28T00:00:00Z',
          actions: [],
        },
        201
      );
    }
    if (url.pathname === `/api/v1/situations/${SITUATION_ID}/plan` && method === 'GET') {
      return jsonResponse({
        id: PLAN_ID,
        situation_id: SITUATION_ID,
        version: 1,
        summary: 'Check cloud storage first.',
        created_at: '2026-12-28T00:00:00Z',
        actions: [],
      });
    }
    if (url.pathname === `/api/v1/situations/${SITUATION_ID}/replan` && method === 'POST') {
      return jsonResponse(
        {
          id: PLAN_ID,
          situation_id: SITUATION_ID,
          version: 2,
          summary: 'Updated plan after deadline shift.',
          created_at: '2026-12-28T00:00:00Z',
          actions: [],
        },
        201
      );
    }
    if (url.pathname === `/api/v1/situations/${SITUATION_ID}/actions` && method === 'POST') {
      return jsonResponse(
        {
          id: ACTION_ID,
          plan_id: PLAN_ID,
          title: 'Open Google Drive on phone',
          description: '',
          priority: 'high',
          status: 'pending',
          position: 0,
          blocked_reason: null,
          completed_at: null,
          created_at: '2026-12-28T00:00:00Z',
          events: [],
        },
        201
      );
    }
    if (url.pathname === `/api/v1/actions/${ACTION_ID}` && method === 'PATCH') {
      if (actionPatchShouldFail) {
        return jsonResponse({ detail: 'Database error' }, 500);
      }
      return jsonResponse({
        id: ACTION_ID,
        plan_id: PLAN_ID,
        title: 'Open Google Drive on phone',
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
    if (
      (url.pathname === `/api/v1/actions/${ACTION_ID}` ||
        url.pathname === `/api/v1/situations/${SITUATION_ID}`) &&
      method === 'DELETE'
    ) {
      return new Response(null, { status: 204 });
    }
    if (url.pathname === `/api/v1/situations/${SITUATION_ID}` && method === 'PATCH') {
      return jsonResponse({
        id: SITUATION_ID,
        user_id: USER.id,
        title: 'Updated title',
        description: 'Desc',
        category: 'tech',
        urgency: 'high',
        status: 'resolved',
        created_at: '2026-12-28T00:00:00Z',
        updated_at: '2026-12-28T00:00:00Z',
        context: null,
        latest_plan: null,
        plans: [],
        check_ins: [],
      });
    }
    if (url.pathname === `/api/v1/situations/${SITUATION_ID}` && method === 'GET') {
      return jsonResponse({
        id: SITUATION_ID,
        user_id: USER.id,
        title: 'Updated title',
        description: 'Desc',
        category: 'tech',
        urgency: 'high',
        status: 'resolved',
        created_at: '2026-12-28T00:00:00Z',
        updated_at: '2026-12-28T00:00:00Z',
        context: null,
        latest_plan: null,
        plans: [],
        check_ins: [],
      });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  await saveSituationContext(SITUATION_ID, {
    available_resources: ['Phone'],
    constraints: ['Low battery'],
  });

  // 503 when AI_SERVICE_URL is unconfigured
  await assert.rejects(
    () => generateRecoveryPlan(SITUATION_ID),
    (err: unknown) =>
      err instanceof ApiError &&
      err.code === 'SERVICE_UNAVAILABLE' &&
      err.status === 503 &&
      err.message === 'AI service is not configured.'
  );

  // Connected AI succeeds
  aiConfigured = true;
  const plan = await generateRecoveryPlan(SITUATION_ID);
  assert.equal(plan.version, 1);

  const fetchedPlan = await getRecoveryPlan(SITUATION_ID);
  assert.equal(fetchedPlan.id, PLAN_ID);

  const replanned = await replanRecovery(SITUATION_ID, { reason: 'Deadline moved' });
  assert.equal(replanned.version, 2);

  const createdAction = await createAction(SITUATION_ID, {
    title: 'Open Google Drive on phone',
    priority: 'high',
  });
  assert.equal(createdAction.id, ACTION_ID);

  // Optimistic rollback on 500
  let uiStatus = 'pending';
  actionPatchShouldFail = true;
  await assert.rejects(() =>
    updateActionStatusOptimistic(
      ACTION_ID,
      { status: 'completed' },
      {
        onOptimisticApply: () => {
          uiStatus = 'completed';
        },
        onRollback: () => {
          uiStatus = 'pending';
        },
      }
    )
  );
  assert.equal(uiStatus, 'pending');

  // Successful action update, situation update/get, and 204 deletes
  actionPatchShouldFail = false;
  const completed = await updateActionStatusOptimistic(
    ACTION_ID,
    { status: 'completed' },
    { onOptimisticApply: () => {}, onRollback: () => {} }
  );
  assert.equal(completed.status, 'completed');

  const updatedSit = await updateSituation(SITUATION_ID, { status: 'resolved' });
  assert.equal(updatedSit.status, 'resolved');
  const detail = await getSituation(SITUATION_ID);
  assert.equal(detail.id, SITUATION_ID);

  await deleteAction(ACTION_ID);
  await deleteSituation(SITUATION_ID);
});

test('Workflow D: Check-in workflow hits /check-ins and matches dashboard mood', async () => {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';

    if (url.pathname === `/api/v1/situations/${SITUATION_ID}/check-ins` && method === 'POST') {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.mood, 'steady');
      return jsonResponse(
        {
          id: '55555555-5555-5555-5555-555555555555',
          situation_id: SITUATION_ID,
          mood: body.mood,
          optional_feedback: body.optional_feedback ?? null,
          created_at: '2026-12-28T00:10:00Z',
        },
        201
      );
    }
    if (url.pathname === `/api/v1/situations/${SITUATION_ID}/check-ins` && method === 'GET') {
      return jsonResponse([
        {
          id: '55555555-5555-5555-5555-555555555555',
          situation_id: SITUATION_ID,
          mood: 'steady',
          optional_feedback: 'Backup found',
          created_at: '2026-12-28T00:10:00Z',
        },
      ]);
    }
    if (url.pathname === '/api/v1/dashboard' && method === 'GET') {
      return jsonResponse({
        total_situations: 1,
        active_situations: 1,
        resolved_situations: 0,
        archived_situations: 0,
        total_actions: 1,
        completed_actions: 1,
        in_progress_actions: 0,
        pending_actions: 0,
        blocked_actions: 0,
        skipped_actions: 0,
        overall_progress_percentage: 100,
        recovery_history: [
          {
            id: SITUATION_ID,
            title: 'Laptop crashed',
            category: 'tech',
            urgency: 'high',
            status: 'active',
            latest_plan_version: 1,
            total_actions: 1,
            completed_actions: 1,
            progress_percentage: 100,
            latest_mood: 'steady',
            updated_at: '2026-12-28T00:10:00Z',
          },
        ],
      });
    }
    if (url.pathname === '/health' && method === 'GET') {
      return jsonResponse({ status: 'ok', service: 'RECLAIM', environment: 'development' });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  const created = await submitCheckIn(SITUATION_ID, {
    mood: 'steady',
    optional_feedback: 'Backup found',
  });
  assert.equal(created.mood, 'steady');

  const list = await getCheckIns(SITUATION_ID);
  assert.equal(list.length, 1);

  const dash = await getDashboard();
  assert.equal(dash.recovery_history[0]?.latest_mood, 'steady');

  const health = await checkBackendHealth();
  assert.equal(health.status, 'ok');
});

test('Workflow E: Session expiration and error matrix (403, 404, 422, 500)', async () => {
  const { store, module } = createMockSecureStore();
  store.set(SECURE_STORAGE_KEYS.refreshToken, 'refresh-expired');
  configureAuthStorage(createExpoSecureStoreAdapter(module));

  const events: AuthEvent[] = [];
  const unsubscribe = onAuthEvent((e) => events.push(e));

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === '/api/v1/auth/refresh') {
      return jsonResponse({ detail: 'Refresh expired' }, 401);
    }
    if (url.pathname === '/api/v1/dashboard') {
      return jsonResponse({ detail: 'Expired' }, 401);
    }
    if (url.pathname === '/api/v1/situations') {
      return jsonResponse(
        { detail: [{ loc: ['body', 'title'], msg: 'Field required' }] },
        422
      );
    }
    if (url.pathname === `/api/v1/situations/${SITUATION_ID}`) {
      return jsonResponse({ detail: 'Forbidden' }, 403);
    }
    if (url.pathname === `/api/v1/situations/${SITUATION_ID}/plan`) {
      return jsonResponse(
        { detail: { code: 'internal_server_error', message: 'An unexpected internal error occurred.' } },
        500
      );
    }
    return jsonResponse({ detail: 'Not found' }, 404);
  }) as typeof fetch;

  await assert.rejects(
    () => getDashboard(),
    (err: unknown) => err instanceof ApiError && err.code === 'UNAUTHORIZED'
  );
  assert.deepEqual(
    events.map((e) => e.type),
    ['session_expired']
  );
  assert.equal(store.get(SECURE_STORAGE_KEYS.refreshToken), undefined);

  await assert.rejects(
    () => createSituation({ title: '', description: 'x', category: 'tech', urgency: 'high' }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.code === 'VALIDATION_ERROR' &&
      err.status === 422 &&
      err.message === 'Field required'
  );

  await assert.rejects(
    () => getSituation(SITUATION_ID),
    (err: unknown) => err instanceof ApiError && err.code === 'FORBIDDEN' && err.status === 403
  );

  await assert.rejects(
    () => getRecoveryPlan(SITUATION_ID),
    (err: unknown) =>
      err instanceof ApiError &&
      err.code === 'SERVER_ERROR' &&
      err.status === 500 &&
      err.message === 'An unexpected internal error occurred.'
  );

  await logout();
  unsubscribe();
});
