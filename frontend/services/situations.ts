import { API_ENDPOINTS } from '../constants/api';
import type {
  AssessSituationRequest,
  SituationContextRequest,
  SituationCreateRequest,
  SituationDetail,
  SituationStatus,
  SituationSummary,
  SituationUpdateRequest,
} from '../types/api';
import { apiRequest } from './api';

export function createSituation(
  payload: SituationCreateRequest,
  signal?: AbortSignal
): Promise<SituationDetail> {
  return apiRequest<SituationDetail, SituationCreateRequest>(
    API_ENDPOINTS.situations.create,
    {
      method: 'POST',
      body: payload,
      signal,
    }
  );
}

export function getSituations(
  status?: SituationStatus,
  signal?: AbortSignal
): Promise<SituationSummary[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<SituationSummary[]>(
    `${API_ENDPOINTS.situations.list}${query}`,
    {
      method: 'GET',
      signal,
    }
  );
}

export function getSituation(
  situationId: string,
  signal?: AbortSignal
): Promise<SituationDetail> {
  return apiRequest<SituationDetail>(
    API_ENDPOINTS.situations.detail(situationId),
    {
      method: 'GET',
      signal,
    }
  );
}

export function updateSituation(
  situationId: string,
  payload: SituationUpdateRequest,
  signal?: AbortSignal
): Promise<SituationDetail> {
  return apiRequest<SituationDetail, SituationUpdateRequest>(
    API_ENDPOINTS.situations.detail(situationId),
    {
      method: 'PATCH',
      body: payload,
      signal,
    }
  );
}

/**
 * Delete a situation (`DELETE /api/v1/situations/{id}`).
 * Note: Pending endpoint implementation on Sumit's backend branch.
 */
export function deleteSituation(
  situationId: string,
  signal?: AbortSignal
): Promise<void> {
  return apiRequest<void>(API_ENDPOINTS.situations.detail(situationId), {
    method: 'DELETE',
    signal,
  });
}

/**
 * Save contextual intake answers (`PUT /api/v1/situations/{id}/context`).
 * Note: Currently Sumit's backend accepts contextual answers at `POST /situations/{id}/assess`.
 */
export function saveSituationContext(
  situationId: string,
  payload: SituationContextRequest,
  signal?: AbortSignal
): Promise<SituationDetail> {
  return apiRequest<SituationDetail, SituationContextRequest>(
    API_ENDPOINTS.situations.context(situationId),
    {
      method: 'PUT',
      body: payload,
      signal,
    }
  );
}

/**
 * Submit contextual answers and generate the initial AI-structured recovery plan.
 */
export function assessSituation(
  situationId: string,
  payload: AssessSituationRequest,
  signal?: AbortSignal
): Promise<SituationDetail> {
  return apiRequest<SituationDetail, AssessSituationRequest>(
    API_ENDPOINTS.situations.assess(situationId),
    {
      method: 'POST',
      body: payload,
      signal,
    }
  );
}
