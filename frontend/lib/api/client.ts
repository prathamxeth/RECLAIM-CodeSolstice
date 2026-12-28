import { getApiBaseUrl, getApiTimeoutMs } from "./config";
import type { ApiErrorPayload, HealthResponse } from "./types";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 0, code = "API_ERROR") {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  timeoutMs?: number;
}

function buildUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { body, headers, timeoutMs = getApiTimeoutMs(), ...init } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildUrl(path), {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      let errorDetail = `Request failed with status ${response.status}`;
      let errorCode = "HTTP_ERROR";
      try {
        const payload = (await response.json()) as ApiErrorPayload;
        errorDetail = payload.detail || payload.message || errorDetail;
        errorCode = payload.code || errorCode;
      } catch {
        // Response body is not JSON; retain default HTTP status error message.
      }
      throw new ApiClientError(errorDetail, response.status, errorCode);
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiClientError(
        `Request timed out after ${timeoutMs}ms`,
        408,
        "TIMEOUT_ERROR"
      );
    }
    throw new ApiClientError(
      error instanceof Error ? error.message : "Network request failed",
      0,
      "NETWORK_ERROR"
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export function checkBackendHealth(timeoutMs?: number): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/health", {
    method: "GET",
    timeoutMs,
  });
}
