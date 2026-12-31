import { NextRequest, NextResponse } from "next/server";
import {
  BACKEND_URL,
  clearAuthCookies,
  getTokens,
  isSameOrigin,
  setAuthCookies,
} from "@/lib/bffAuth";
import {
  classifyProxyFetchError,
  createUpstreamSignal,
  normalizeUpstreamErrorBody,
} from "@/lib/bffProxyUtils";

export const maxDuration = 60;

export const maxDuration = 60;

function resolveRequestId(req: NextRequest): string {
  const raw = req.headers.get("X-Request-ID")?.trim();
  if (raw && /^[A-Za-z0-9._-]{1,64}$/.test(raw)) {
    return raw;
  }
  return crypto.randomUUID().replace(/-/g, "");
}

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const requestId = resolveRequestId(req);

  if (req.method !== "GET" && !isSameOrigin(req)) {
    return NextResponse.json(
      { detail: "Invalid origin" },
      { status: 403, headers: { "X-Request-ID": requestId } }
    );
  }

  const { path } = await context.params;
  const targetUrl = `${BACKEND_URL}/api/v1/${path.join("/")}${req.nextUrl.search}`;
  const { accessToken, refreshToken } = await getTokens();

  const body =
    req.method === "GET" || req.method === "HEAD"
      ? undefined
      : await req.text();

  const callUpstream = async (token: string | null): Promise<Response> => {
    const guard = createUpstreamSignal(req.signal);
    try {
      return await fetch(targetUrl, {
        method: req.method,
        headers: {
          "Content-Type": "application/json",
          "X-Request-ID": requestId,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body,
        signal: guard.signal,
      });
    } catch (err) {
      const classified = classifyProxyFetchError(
        err,
        req.signal.aborted,
        guard.didTimeout()
      );
      throw classified;
    } finally {
      guard.cleanup();
    }
  };

  const callRefresh = async (token: string): Promise<Response> => {
    const guard = createUpstreamSignal(req.signal);
    try {
      return await fetch(`${BACKEND_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Request-ID": requestId,
        },
        body: JSON.stringify({ refresh_token: token }),
        signal: guard.signal,
      });
    } catch (err) {
      throw classifyProxyFetchError(err, req.signal.aborted, guard.didTimeout());
    } finally {
      guard.cleanup();
    }
  };

  const errorJson = (status: number, code: string, message: string) =>
    NextResponse.json(
      { detail: { code, message } },
      { status, headers: { "X-Request-ID": requestId } }
    );

  let refreshedTokens: { access_token: string; refresh_token: string } | null = null;
  let activeToken = accessToken;

  try {
    if (!activeToken && refreshToken) {
      const refreshRes = await callRefresh(refreshToken);
      if (!refreshRes.ok) {
        const failRes = NextResponse.json(
          { detail: "Session expired" },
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

    let upstream = await callUpstream(activeToken);

    if (upstream.status === 401 && refreshToken && !refreshedTokens) {
      const refreshRes = await callRefresh(refreshToken);

      if (refreshRes.ok) {
        refreshedTokens = (await refreshRes.json()) as {
          access_token: string;
          refresh_token: string;
        };
        upstream = await callUpstream(refreshedTokens.access_token);
      } else {
        const failRes = NextResponse.json(
          { detail: "Session expired" },
          { status: 401, headers: { "X-Request-ID": requestId } }
        );
        clearAuthCookies(failRes);
        return failRes;
      }
    }

    const rawData = await upstream.text();
    const normalized = normalizeUpstreamErrorBody(
      upstream.status,
      upstream.headers.get("Content-Type"),
      rawData
    );
    const upstreamRequestId = upstream.headers.get("X-Request-ID") || requestId;
    const isNullBody =
      upstream.status === 204 || upstream.status === 205 || upstream.status === 304;
    const res = new NextResponse(isNullBody ? null : normalized.body, {
      status: upstream.status,
      headers: {
        "Content-Type": normalized.contentType,
        "X-Request-ID": upstreamRequestId,
      },
    });
    if (refreshedTokens) {
      setAuthCookies(res, refreshedTokens.access_token, refreshedTokens.refresh_token);
    }
    return res;
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "status" in err &&
      "code" in err &&
      "message" in err
    ) {
      const proxyErr = err as { status: number; code: string; message: string };
      return errorJson(proxyErr.status, proxyErr.code, proxyErr.message);
    }
    return errorJson(502, "upstream_unreachable", "Unable to reach backend service.");
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
