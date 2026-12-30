import { AI_REQUEST_TIMEOUT_MS, API_ENDPOINTS } from '../constants/api';
import type {
  ActionItemCreateRequest,
  ActionItemRead,
  ActionItemUpdateRequest,
  FollowUpRequest,
  FollowUpResponse,
  PlanGenerateRequest,
  RecoveryPlanRead,
  ReplanSituationRequest,
} from '../types/api';
import { apiRequest } from './api';

export function generateRecoveryPlan(
  situationId: string,
  payload: PlanGenerateRequest = {},
  signal?: AbortSignal
): Promise<RecoveryPlanRead> {
  return apiRequest<RecoveryPlanRead, PlanGenerateRequest>(
    API_ENDPOINTS.situations.plan(situationId),
    {
      method: 'POST',
      body: payload,
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
      signal,
    }
  );
}

export function getRecoveryPlan(
  situationId: string,
  signal?: AbortSignal
): Promise<RecoveryPlanRead> {
  return apiRequest<RecoveryPlanRead>(
    API_ENDPOINTS.situations.plan(situationId),
    {
      method: 'GET',
      signal,
    }
  );
}

export function replanRecovery(
  situationId: string,
  payload: ReplanSituationRequest = {},
  signal?: AbortSignal
): Promise<RecoveryPlanRead> {
  return apiRequest<RecoveryPlanRead, ReplanSituationRequest>(
    API_ENDPOINTS.situations.replan(situationId),
    {
      method: 'POST',
      body: payload,
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
      signal,
    }
  );
}

export function followUpSituation(
  situationId: string,
  payload: FollowUpRequest,
  signal?: AbortSignal
): Promise<FollowUpResponse> {
  return apiRequest<FollowUpResponse, FollowUpRequest>(
    API_ENDPOINTS.situations.followUp(situationId),
    {
      method: 'POST',
      body: payload,
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
      signal,
    }
  );
}

export function createAction(
  situationId: string,
  payload: ActionItemCreateRequest,
  signal?: AbortSignal
): Promise<ActionItemRead> {
  return apiRequest<ActionItemRead, ActionItemCreateRequest>(
    API_ENDPOINTS.situations.actions(situationId),
    {
      method: 'POST',
      body: payload,
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
      signal,
    }
  );
}

export function updateActionStatus(
  actionId: string,
  payload: ActionItemUpdateRequest,
  signal?: AbortSignal
): Promise<ActionItemRead> {
  return apiRequest<ActionItemRead, ActionItemUpdateRequest>(
    API_ENDPOINTS.actions.detail(actionId),
    {
      method: 'PATCH',
      body: payload,
      signal,
    }
  );
}

/**
 * Perform an optimistic checklist update and automatically invoke `onRollback` if the server request fails.
 */
export async function updateActionStatusOptimistic(
  actionId: string,
  payload: ActionItemUpdateRequest,
  hooks: {
    onOptimisticApply: () => void;
    onRollback: (error: unknown) => void;
  },
  signal?: AbortSignal
): Promise<ActionItemRead> {
  hooks.onOptimisticApply();
  try {
    return await updateActionStatus(actionId, payload, signal);
  } catch (error) {
    hooks.onRollback(error);
    throw error;
  }
}

export function deleteAction(
  actionId: string,
  signal?: AbortSignal
): Promise<void> {
  return apiRequest<void>(API_ENDPOINTS.actions.detail(actionId), {
    method: 'DELETE',
    signal,
  });
}
