import { API_ENDPOINTS } from '../constants/api';
import type { DashboardResponse, HealthResponse } from '../types/api';
import { apiOriginRequest, apiRequest } from './api';

/**
 * Fetch aggregated recovery dashboard summary (`GET /api/v1/dashboard`).
 * Pending dedicated `/dashboard` endpoint on Sumit's backend.
 */
export function getDashboard(signal?: AbortSignal): Promise<DashboardResponse> {
  return apiRequest<DashboardResponse>(API_ENDPOINTS.dashboard, {
    method: 'GET',
    signal,
  });
}

/**
 * Verify backend service reachability via root `GET /health`.
 */
export function checkBackendHealth(
  signal?: AbortSignal
): Promise<HealthResponse> {
  return apiOriginRequest<HealthResponse>(API_ENDPOINTS.health, {
    method: 'GET',
    signal,
  });
}
