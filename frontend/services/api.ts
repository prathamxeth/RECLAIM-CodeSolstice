import {
  API_MAX_IDEMPOTENT_RETRIES,
  API_RETRY_BASE_DELAY_MS,
  API_TIMEOUT_MS,
  getApiBaseUrl,
} from '../constants/api';
import type { ApiErrorCode, ApiErrorPayload } from '../types/api';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly detail?: unknown;
  readonly requestId?: string;

  constructor(
    message: string,
    options: {
      code: ApiErrorCode;
      status?: number;
      retryable?: boolean;
      detail?: unknown;
      requestId?: string;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = options.code;
    this.status = options.status ?? 0;
    this.retryable = options.retryable ?? false;
    this.detail = options.detail;
    this.requestId = options.requestId;
  }
}

export interface ApiRequestOptions<TBody = unknown> {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: TBody;
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Override base URL (pass `''` for same-origin `/api/auth/*` routes). */
  baseUrl?: string;
  /** Optional deduplication key for concurrent GET requests. */
  dedupeKey?: string;
  /** Override retry count (only applied to idempotent GET requests). */
  maxRetries?: number;
}

type SessionExpiredHandler = () => void | Promise<void>;

let onSessionExpired: SessionExpiredHandler | null = null;
let isDeviceOnline = true;

const inFlightGetRequests = new Map<string, Promise<unknown>>();

const REDACTED_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'password',
  'access_token',
  'refresh_token',
  'token',
  'api_key',
]);

function isDevEnvironment(): boolean {
  return process.env.NODE_ENV !== 'production';
}

function sanitizeForLog(value: unknown): unknown {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeForLog);
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    result[key] = REDACTED_KEYS.has(key.toLowerCase())
      ? '[REDACTED]'
      : sanitizeForLog(val);
  }
  return result;
}

function devLog(event: string, meta?: Record<string, unknown>): void {
  if (!isDevEnvironment()) {
    return;
  }
  if (meta) {
    console.debug(`[RECLAIM API] ${event}`, sanitizeForLog(meta));
  } else {
    console.debug(`[RECLAIM API] ${event}`);
  }
}

export function configureApiSessionHooks(hooks: {
  onSessionExpired: SessionExpiredHandler;
}): void {
  onSessionExpired = hooks.onSessionExpired;
}

/**
 * Update connectivity state (e.g. from browser `online`/`offline` events) so offline requests fail fast.
 */
export function setNetworkOnlineState(online: boolean): void {
  isDeviceOnline = online;
  devLog('network_state_changed', { online });
}

export function getNetworkOnlineState(): boolean {
  return isDeviceOnline;
}

function isIdempotentMethod(method: string): boolean {
  return method === 'GET';
}

function buildUrl(path: string, baseUrl?: string): string {
  const resolvedBase = (baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${resolvedBase}${normalizedPath}`;
}

function mapStatusToErrorCode(status: number): ApiErrorCode {
  switch (status) {
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 408:
      return 'TIMEOUT';
    case 409:
      return 'CONFLICT';
    case 422:
    case 400:
      return 'VALIDATION_ERROR';
    case 429:
      return 'RATE_LIMITED';
    case 503:
      return 'SERVICE_UNAVAILABLE';
    default:
      return status >= 500 ? 'SERVER_ERROR' : 'UNKNOWN_ERROR';
  }
}

function extractErrorMessage(payload: ApiErrorPayload, status: number): string {
  if (typeof payload.detail === 'string' && payload.detail.trim()) {
    return payload.detail;
  }
  if (
    payload.detail &&
    !Array.isArray(payload.detail) &&
    typeof payload.detail === 'object'
  ) {
    const nested = payload.detail;
    if (typeof nested.message === 'string' && nested.message.trim()) {
      return nested.message;
    }
    if (typeof nested.code === 'string' && nested.code.trim()) {
      return nested.code;
    }
  }
  if (Array.isArray(payload.detail) && payload.detail.length > 0) {
    const first = payload.detail[0];
    if (first?.msg) {
      return first.msg;
    }
  }
  if (payload.message && payload.message.trim()) {
    return payload.message;
  }
  return `Request failed with status ${status}`;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(
      new ApiError('Request was cancelled.', {
        code: 'CANCELLED',
        retryable: false,
      })
    );
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(
        new ApiError('Request was cancelled.', {
          code: 'CANCELLED',
          retryable: false,
        })
      );
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function buildGetDedupeKey(
  url: string,
  options: ApiRequestOptions<unknown>
): string {
  const customHeaders = options.headers
    ? Object.entries(options.headers)
        .filter(([k]) => !REDACTED_KEYS.has(k.toLowerCase()))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k.toLowerCase()}=${v}`)
        .join('&')
    : '';
  return `${url}${customHeaders ? `::${customHeaders}` : ''}`;
}

export function getInFlightGetRequestCount(): number {
  return inFlightGetRequests.size;
}

function composeAbortSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void; wasTimedOut: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

function generateRequestId(): string {
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoObj?.randomUUID) {
    return cryptoObj.randomUUID().replace(/-/g, '');
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

async function executeRequest<TResponse, TBody>(
  path: string,
  options: ApiRequestOptions<TBody>,
  attempt: number
): Promise<TResponse> {
  if (options.signal?.aborted) {
    throw new ApiError('Request was cancelled.', {
      code: 'CANCELLED',
      retryable: false,
    });
  }

  if (!isDeviceOnline) {
    throw new ApiError('No internet connection. Check your network and try again.', {
      code: 'OFFLINE',
      retryable: true,
    });
  }

  const method = options.method ?? 'GET';
  const timeoutMs = options.timeoutMs ?? API_TIMEOUT_MS;
  const url = buildUrl(path, options.baseUrl);
  const requestId =
    options.headers?.['X-Request-ID'] ??
    options.headers?.['x-request-id'] ??
    generateRequestId();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Request-ID': requestId,
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  const { signal, cleanup, wasTimedOut } = composeAbortSignal(
    timeoutMs,
    options.signal
  );

  devLog('request_start', { method, url, attempt, requestId, headers });

  try {
    const response = await fetch(url, {
      method,
      headers,
      signal,
      credentials: 'same-origin',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (!response.ok) {
      let payload: ApiErrorPayload = {};
      try {
        payload = (await response.json()) as ApiErrorPayload;
      } catch {
        // Non-JSON error body; keep empty payload.
      }

      if (response.status === 401 && onSessionExpired) {
        await onSessionExpired();
      }

      const responseRequestId =
        response.headers.get('X-Request-ID') ??
        (payload.detail &&
        !Array.isArray(payload.detail) &&
        typeof payload.detail === 'object'
          ? payload.detail.request_id
          : undefined) ??
        requestId;
      const code = mapStatusToErrorCode(response.status);
      const retryable = response.status === 429 || response.status >= 500;
      const error = new ApiError(extractErrorMessage(payload, response.status), {
        code,
        status: response.status,
        retryable,
        detail: payload.detail,
        requestId: responseRequestId,
      });

      const maxRetries = isIdempotentMethod(method)
        ? (options.maxRetries ?? API_MAX_IDEMPOTENT_RETRIES)
        : 0;

      if (retryable && response.status !== 429 && attempt < maxRetries) {
        const delayMs = API_RETRY_BASE_DELAY_MS * 2 ** attempt;
        devLog('retrying_idempotent_request', { method, url, attempt, delayMs });
        await sleep(delayMs, options.signal);
        return executeRequest<TResponse, TBody>(path, options, attempt + 1);
      }

      throw error;
    }

    if (response.status === 204) {
      return undefined as TResponse;
    }

    try {
      const data = (await response.json()) as TResponse;
      devLog('request_success', { method, url, status: response.status });
      return data;
    } catch {
      throw new ApiError('Received an invalid response from the server.', {
        code: 'INVALID_PAYLOAD',
        status: response.status,
        retryable: false,
        requestId,
      });
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (options.signal?.aborted && !wasTimedOut()) {
      throw new ApiError('Request was cancelled.', {
        code: 'CANCELLED',
        retryable: false,
        requestId,
      });
    }

    const isTimeout =
      wasTimedOut() || (error instanceof Error && error.name === 'AbortError');
    const maxRetries = isIdempotentMethod(method)
      ? (options.maxRetries ?? API_MAX_IDEMPOTENT_RETRIES)
      : 0;

    if (attempt < maxRetries) {
      const delayMs = API_RETRY_BASE_DELAY_MS * 2 ** attempt;
      devLog('retrying_after_transport_error', {
        method,
        url,
        attempt,
        isTimeout,
        delayMs,
      });
      await sleep(delayMs, options.signal);
      return executeRequest<TResponse, TBody>(path, options, attempt + 1);
    }

    if (isTimeout) {
      throw new ApiError(`Request timed out after ${timeoutMs}ms.`, {
        code: 'TIMEOUT',
        status: 408,
        retryable: true,
        requestId,
      });
    }

    throw new ApiError(
      'Unable to reach the server. Check your connection and backend availability.',
      {
        code: 'NETWORK_ERROR',
        retryable: true,
        detail: error instanceof Error ? error.message : String(error),
        requestId,
      }
    );
  } finally {
    cleanup();
  }
}

/**
 * Send a typed same-origin BFF API request with timeout, cancellation,
 * X-Request-ID correlation, and safe idempotent GET retries.
 */
export async function apiRequest<TResponse, TBody = unknown>(
  path: string,
  options: ApiRequestOptions<TBody> = {}
): Promise<TResponse> {
  const method = options.method ?? 'GET';
  if (method === 'GET' && !options.signal) {
    const key =
      options.dedupeKey ??
      buildGetDedupeKey(buildUrl(path, options.baseUrl), options);
    const existing = inFlightGetRequests.get(key);
    if (existing) {
      devLog('deduped_get_request', { key });
      return existing as Promise<TResponse>;
    }
    const promise = executeRequest<TResponse, TBody>(path, options, 0).finally(
      () => {
        inFlightGetRequests.delete(key);
      }
    );
    inFlightGetRequests.set(key, promise);
    return promise;
  }

  return executeRequest<TResponse, TBody>(path, options, 0);
}

/**
 * Helper for root BFF routes (outside `/api/proxy`), such as `/api/auth/*`.
 */
export function apiOriginRequest<TResponse, TBody = unknown>(
  path: string,
  options: Omit<ApiRequestOptions<TBody>, 'baseUrl'> = {}
): Promise<TResponse> {
  return apiRequest<TResponse, TBody>(path, {
    ...options,
    baseUrl: '',
  });
}
