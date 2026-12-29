import { API_AUTH_ENDPOINTS, API_ENDPOINTS } from '../constants/api';
import type {
  UserLoginRequest,
  UserRead,
  UserRegisterRequest,
  UserUpdateRequest,
} from '../types/api';
import { apiOriginRequest, apiRequest } from './api';

export interface BffAuthStatusResponse {
  ok: boolean;
}

export interface BffMeResponse {
  authenticated: boolean;
  user?: UserRead;
}

export function register(
  payload: UserRegisterRequest,
  signal?: AbortSignal
): Promise<BffAuthStatusResponse> {
  return apiOriginRequest<BffAuthStatusResponse, UserRegisterRequest>(
    API_AUTH_ENDPOINTS.register,
    {
      method: 'POST',
      body: payload,
      signal,
    }
  );
}

export function login(
  payload: UserLoginRequest,
  signal?: AbortSignal
): Promise<BffAuthStatusResponse> {
  return apiOriginRequest<BffAuthStatusResponse, UserLoginRequest>(
    API_AUTH_ENDPOINTS.login,
    {
      method: 'POST',
      body: payload,
      signal,
    }
  );
}

export function logout(signal?: AbortSignal): Promise<BffAuthStatusResponse> {
  return apiOriginRequest<BffAuthStatusResponse>(API_AUTH_ENDPOINTS.logout, {
    method: 'POST',
    signal,
  });
}

export async function getSession(
  signal?: AbortSignal
): Promise<BffMeResponse> {
  return apiOriginRequest<BffMeResponse>(API_AUTH_ENDPOINTS.me, {
    method: 'GET',
    signal,
  });
}

export function getMe(signal?: AbortSignal): Promise<UserRead> {
  return apiRequest<UserRead>(API_ENDPOINTS.users.me, {
    method: 'GET',
    signal,
  });
}

export function updateMe(
  payload: UserUpdateRequest,
  signal?: AbortSignal
): Promise<UserRead> {
  return apiRequest<UserRead, UserUpdateRequest>(API_ENDPOINTS.users.me, {
    method: 'PATCH',
    body: payload,
    signal,
  });
}

export function deleteMe(signal?: AbortSignal): Promise<void> {
  return apiRequest<void>(API_ENDPOINTS.users.me, {
    method: 'DELETE',
    signal,
  });
}
