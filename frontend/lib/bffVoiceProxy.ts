import { NextRequest, NextResponse } from "next/server";
import {
  BACKEND_URL,
  clearAuthCookies,
  getTokens,
  isSameOrigin,
  setAuthCookies,
} from "@/lib/bffAuth";

export const VOICE_BFF_TIMEOUT_MS = 35_000;
export const VOICE_LONG_TTS_BFF_TIMEOUT_MS = 100_000;

export interface BffVoiceProxyResult {
  upstream: Response;
  refreshedTokens: { access_token: string; refresh_token: string } | null;
  requestId: string;
}

function getOrCreateRequestId(req: NextRequest): string {
  const raw = req.headers.get("X-Request-ID")?.trim();
  if (raw && /^[A-Za-z0-9._-]{1,64}$/.test(raw)) {
    return raw;
  }
  return crypto.randomUUID().replace(/-/g, "");
}

function linkAbortSignal(
  externalSignal: AbortSignal,
  timeoutMs: number
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort(externalSignal.reason);
  if (externalSignal.aborted) {
    controller.abort(externalSignal.reason);
  } else {
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal.removeEventListener("abort", onExternalAbort);
    },
  };
}

export async function forwardVoiceRequest(
  req: NextRequest,
  backendPath: string,
  buildRequestInit: (token: string, requestId: string, signal: AbortSignal) => RequestInit,
  timeoutMs: number = VOICE_BFF_TIMEOUT_MS
): Promise<BffVoiceProxyResult | NextResponse> {
  const requestId = getOrCreateRequestId(req);

  if (!isSameOrigin(req)) {
    return NextResponse.json(
      {
        detail: {
          code: "invalid_origin",
          message: "Invalid request origin.",
          recoverable: false,
          request_id: requestId,
        },
      },
      { status: 403, headers: { "X-Request-ID": requestId } }
    );
  }

  const { accessToken, refreshToken } = await getTokens();
  if (!accessToken && !refreshToken) {
    return NextResponse.json(
      {
        detail: {
          code: "authentication_required",
          message: "Authentication required.",
          recoverable: false,
          request_id: requestId,
        },
      },
      { status: 401, headers: { "X-Request-ID": requestId } }
    );
  }

  const targetUrl = `${BACKEND_URL}${backendPath}`;
  const { signal, cleanup, didTimeout } = linkAbortSignal(req.signal, timeoutMs);

  try {
    let activeToken = accessToken;
    let refreshedTokens: { access_token: string; refresh_token: string } | null = null;

    if (!activeToken && refreshToken) {
      const refreshRes = await fetch(`${BACKEND_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Request-ID": requestId,
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
        signal,
      });
      if (!refreshRes.ok) {
        const failRes = NextResponse.json(
          {
            detail: {
              code: "session_expired",
              message: "Session expired. Please sign in again.",
              recoverable: false,
              request_id: requestId,
            },
          },
          { status: 401, headers: { "X-Request-ID": requestId } }
        );
        clearAuthCookies(failRes);
        return failRes;
      }
      refreshedTokens = (await refreshRes.json()) as {
        access_token: string;
        refresh_token: string;
      };
      activeToken = refreshedTokens.access_token;
    }

    let upstream = await fetch(
      targetUrl,
      buildRequestInit(activeToken as string, requestId, signal)
    );

    if (upstream.status === 401 && refreshToken && !refreshedTokens) {
      const refreshRes = await fetch(`${BACKEND_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Request-ID": requestId,
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
        signal,
      });

      if (!refreshRes.ok) {
        const failRes = NextResponse.json(
          {
            detail: {
              code: "session_expired",
              message: "Session expired. Please sign in again.",
              recoverable: false,
              request_id: requestId,
            },
          },
          { status: 401, headers: { "X-Request-ID": requestId } }
        );
        clearAuthCookies(failRes);
        return failRes;
      }

      refreshedTokens = (await refreshRes.json()) as {
        access_token: string;
        refresh_token: string;
      };
      upstream = await fetch(
        targetUrl,
        buildRequestInit(refreshedTokens.access_token, requestId, signal)
      );
    }

    const upstreamRequestId = upstream.headers.get("X-Request-ID") || requestId;
    return {
      upstream,
      refreshedTokens,
      requestId: upstreamRequestId,
    };
  } catch (err) {
    if (req.signal.aborted) {
      return NextResponse.json(
        {
          detail: {
            code: "client_cancelled",
            message: "Voice request cancelled.",
            recoverable: true,
            request_id: requestId,
          },
        },
        { status: 499, headers: { "X-Request-ID": requestId } }
      );
    }
    if (didTimeout() || (err instanceof DOMException && err.name === "AbortError")) {
      return NextResponse.json(
        {
          detail: {
            code: "voice_provider_timeout",
            message: "Voice service timed out. Please try again.",
            recoverable: true,
            request_id: requestId,
          },
        },
        { status: 504, headers: { "X-Request-ID": requestId } }
      );
    }
    return NextResponse.json(
      {
        detail: {
          code: "voice_provider_unavailable",
          message: "Unable to reach voice service.",
          recoverable: true,
          request_id: requestId,
        },
      },
      { status: 503, headers: { "X-Request-ID": requestId } }
    );
  } finally {
    cleanup();
  }
}

export function attachRefreshedCookies(
  res: NextResponse,
  refreshedTokens: { access_token: string; refresh_token: string } | null
): NextResponse {
  if (refreshedTokens) {
    setAuthCookies(res, refreshedTokens.access_token, refreshedTokens.refresh_token);
  }
  return res;
}
