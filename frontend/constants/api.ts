export const API_TIMEOUT_MS = 15_000;
export const API_MAX_IDEMPOTENT_RETRIES = 2;
export const API_RETRY_BASE_DELAY_MS = 400;

/**
 * Environment-specific base URLs for Expo / React Native development.
 * Configure EXPO_PUBLIC_API_BASE_URL in your local .env (never commit personal IPs).
 */
export const API_BASE_URL_TARGETS = {
  androidEmulator: 'http://10.0.2.2:8000/api/v1',
  iosSimulator: 'http://localhost:8000/api/v1',
  physicalDeviceTemplate: 'http://<DEVELOPMENT_MACHINE_LAN_IP>:8000/api/v1',
  productionTemplate: 'https://<DEPLOYED_BACKEND>/api/v1',
} as const;

const DEFAULT_FALLBACK_API_BASE_URL = API_BASE_URL_TARGETS.iosSimulator;

/**
 * Normalize a configured base URL so it always ends with `/api/v1` (without trailing slash).
 */
export function normalizeApiBaseUrl(rawUrl?: string): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return DEFAULT_FALLBACK_API_BASE_URL;
  }
  const withoutTrailingSlash = trimmed.replace(/\/+$/, '');
  if (withoutTrailingSlash.endsWith('/api/v1')) {
    return withoutTrailingSlash;
  }
  return `${withoutTrailingSlash}/api/v1`;
}

/**
 * Derive the backend root URL (e.g. `http://localhost:8000`) for root endpoints like `/health`.
 */
export function getBackendOriginUrl(apiBaseUrl: string = getApiBaseUrl()): string {
  return apiBaseUrl.replace(/\/api\/v1$/, '');
}

/**
 * Centralized API base URL sourced from EXPO_PUBLIC_API_BASE_URL.
 * Never store private keys, database credentials, or LLM secrets in EXPO_PUBLIC_* variables.
 */
export function getApiBaseUrl(): string {
  const raw =
    process.env.EXPO_PUBLIC_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_URL;
  return normalizeApiBaseUrl(raw);
}

export const API_ENDPOINTS = {
  health: '/health',
  auth: {
    register: '/auth/register',
    login: '/auth/login',
    demo: '/auth/demo',
    refresh: '/auth/refresh',
    logout: '/auth/logout',
    me: '/auth/me',
  },
  users: {
    me: '/users/me',
  },
  situations: {
    list: '/situations',
    create: '/situations',
    detail: (id: string) => `/situations/${encodeURIComponent(id)}`,
    context: (id: string) => `/situations/${encodeURIComponent(id)}/context`,
    assess: (id: string) => `/situations/${encodeURIComponent(id)}/assess`,
    plan: (id: string) => `/situations/${encodeURIComponent(id)}/plan`,
    replan: (id: string) => `/situations/${encodeURIComponent(id)}/replan`,
    actions: (id: string) => `/situations/${encodeURIComponent(id)}/actions`,
    checkins: (id: string) => `/situations/${encodeURIComponent(id)}/checkins`,
  },
  actions: {
    detail: (id: string) => `/actions/${encodeURIComponent(id)}`,
  },
  dashboard: '/dashboard',
} as const;

export const SECURE_STORAGE_KEYS = {
  refreshToken: 'reclaim_refresh_token',
  sessionUser: 'reclaim_session_user',
} as const;
