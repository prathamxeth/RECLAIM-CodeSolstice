import { API_ENDPOINTS } from '../constants/api';
import type {
  ActionItemCreateRequest,
  ActionItemRead,
  ActionItemUpdateRequest,
  GeneratePlanRequest,
  RecoveryPlanRead,
  ReplanSituationRequest,
  SituationDetail,
} from '../types/api';
import { ApiError, apiRequest } from './api';
import { getSituation } from './situations';

/**
 * Generate a recovery plan (`POST /api/v1/situations/{id}/plan`).
 * Pending dedicated `/plan` route on Sumit's backend (currently handled via `assessSituation`).
 */
export function generateRecoveryPlan(
  situationId: string,
  payload: GeneratePlanRequest = {},
  signal?: AbortSignal
): Promise<RecoveryPlanRead> {
  return apiRequest<RecoveryPlanRead, GeneratePlanRequest>(
    API_ENDPOINTS.situations.plan(situationId),
    {
      method: 'POST',
      body: payload,
      signal,
    }
  );
}

/**
 * Retrieve the active recovery plan (`GET /api/v1/situations/{id}/plan`).
 * Falls back to `getSituation(id).active_plan` if `/plan` returns 404.
 */
export async function getRecoveryPlan(
  situationId: string,
  signal?: AbortSignal
): Promise<RecoveryPlanRead | null> {
  try {
    return await apiRequest<RecoveryPlanRead>(
      API_ENDPOINTS.situations.plan(situationId),
      {
        method: 'GET',
        signal,
      }
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      const detail = await getSituation(situationId, signal);
      return detail.active_plan;
    }
    throw error;
  }
}

export function replanRecovery(
  situationId: string,
  payload: ReplanSituationRequest,
  signal?: AbortSignal
): Promise<SituationDetail> {
  return apiRequest<SituationDetail, ReplanSituationRequest>(
    API_ENDPOINTS.situations.replan(situationId),
    {
      method: 'POST',
      body: payload,
      signal,
    }
  );
}

/**
 * Create a checklist action (`POST /api/v1/situations/{id}/actions`).
 * Pending dedicated route on Sumit's backend.
 */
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

/**
 * Delete a checklist action (`DELETE /api/v1/actions/{id}`).
 * Pending dedicated route on Sumit's backend.
 */
export function deleteAction(
  actionId: string,
  signal?: AbortSignal
): Promise<void> {
  return apiRequest<void>(API_ENDPOINTS.actions.detail(actionId), {
    method: 'DELETE',
    signal,
  });
}
