import { API_ENDPOINTS } from '../constants/api';
import type { CheckInCreateRequest, CheckInRead } from '../types/api';
import { apiRequest } from './api';

export function submitCheckIn(
  situationId: string,
  payload: CheckInCreateRequest,
  signal?: AbortSignal
): Promise<CheckInRead> {
  return apiRequest<CheckInRead, CheckInCreateRequest>(
    API_ENDPOINTS.situations.checkins(situationId),
    {
      method: 'POST',
      body: payload,
      signal,
    }
  );
}

export function getCheckIns(
  situationId: string,
  signal?: AbortSignal
): Promise<CheckInRead[]> {
  return apiRequest<CheckInRead[]>(
    API_ENDPOINTS.situations.checkins(situationId),
    {
      method: 'GET',
      signal,
    }
  );
}
