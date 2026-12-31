import { API_ENDPOINTS } from '../constants/api';
import type {
  SituationContextRead,
  SituationContextUpsertRequest,
  SituationCreateRequest,
  SituationDetail,
  SituationResolveRequest,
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

export function resolveSituation(
  situationId: string,
  payload: SituationResolveRequest = {},
  signal?: AbortSignal
): Promise<SituationDetail> {
  return apiRequest<SituationDetail, SituationResolveRequest>(
    API_ENDPOINTS.situations.resolve(situationId),
    {
      method: 'POST',
      body: payload,
      signal,
    }
  );
}

export function deleteSituation(
  situationId: string,
  signal?: AbortSignal
): Promise<void> {
  return apiRequest<void>(API_ENDPOINTS.situations.detail(situationId), {
    method: 'DELETE',
    signal,
  });
}

export function saveSituationContext(
  situationId: string,
  payload: SituationContextUpsertRequest,
  signal?: AbortSignal
): Promise<SituationContextRead> {
  return apiRequest<SituationContextRead, SituationContextUpsertRequest>(
    API_ENDPOINTS.situations.context(situationId),
    {
      method: 'PUT',
      body: payload,
      signal,
    }
  );
}
