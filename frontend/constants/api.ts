export const API_TIMEOUT_MS = 15_000;
export const AI_REQUEST_TIMEOUT_MS = 50_000;
export const API_MAX_IDEMPOTENT_RETRIES = 2;
export const API_RETRY_BASE_DELAY_MS = 400;

/**
 * Same-origin Next.js BFF proxy base path (`/api/proxy/*` -> `${BACKEND_API_URL}/api/v1/*`).
 * Authentication uses HttpOnly cookies managed server-side by `lib/bffAuth.ts`.
 */
export const BFF_PROXY_BASE = '/api/proxy';

export function getApiBaseUrl(): string {
  return BFF_PROXY_BASE;
}

export const API_AUTH_ENDPOINTS = {
  register: '/api/auth/register',
  login: '/api/auth/login',
  logout: '/api/auth/logout',
  me: '/api/auth/me',
} as const;

export const API_ENDPOINTS = {
  health: '/health',
  users: {
    me: '/users/me',
  },
  situations: {
    list: '/situations',
    create: '/situations',
    detail: (id: string) => `/situations/${encodeURIComponent(id)}`,
    context: (id: string) => `/situations/${encodeURIComponent(id)}/context`,
    plan: (id: string) => `/situations/${encodeURIComponent(id)}/plan`,
    replan: (id: string) => `/situations/${encodeURIComponent(id)}/replan`,
    followUp: (id: string) => `/situations/${encodeURIComponent(id)}/follow-up`,
    messages: (id: string) => `/situations/${encodeURIComponent(id)}/messages`,
    resolve: (id: string) => `/situations/${encodeURIComponent(id)}/resolve`,
    actions: (id: string) => `/situations/${encodeURIComponent(id)}/actions`,
    checkins: (id: string) => `/situations/${encodeURIComponent(id)}/check-ins`,
  },
  actions: {
    detail: (id: string) => `/actions/${encodeURIComponent(id)}`,
  },
  dashboard: '/dashboard',
} as const;
