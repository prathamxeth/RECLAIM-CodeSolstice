import { NextRequest, NextResponse } from "next/server";
import {
  BACKEND_URL,
  clearAuthCookies,
  getTokens,
  isSameOrigin,
  setAuthCookies,
} from "@/lib/bffAuth";

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  if (req.method !== "GET" && !isSameOrigin(req)) {
    return NextResponse.json({ detail: "Invalid origin" }, { status: 403 });
  }

  const { path } = await context.params;
  const targetUrl = `${BACKEND_URL}/api/v1/${path.join("/")}${req.nextUrl.search}`;
  const { accessToken, refreshToken } = await getTokens();

  const body =
    req.method === "GET" || req.method === "HEAD"
      ? undefined
      : await req.text();

  const requestId = req.headers.get("X-Request-ID");

  const callUpstream = (token: string | null) =>
    fetch(targetUrl, {
      method: req.method,
      headers: {
        "Content-Type": "application/json",
        ...(requestId ? { "X-Request-ID": requestId } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body,
    });

  let upstream = await callUpstream(accessToken);

  if (upstream.status === 401 && refreshToken) {
    const refreshRes = await fetch(`${BACKEND_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (refreshRes.ok) {
      const tokens = await refreshRes.json();
      upstream = await callUpstream(tokens.access_token);
      const data = await upstream.text();
      const res = new NextResponse(data, {
        status: upstream.status,
        headers: {
          "Content-Type":
            upstream.headers.get("Content-Type") || "application/json",
        },
      });
      setAuthCookies(res, tokens.access_token, tokens.refresh_token);
      return res;
    }

    const failRes = NextResponse.json(
      { detail: "Session expired" },
      { status: 401 }
    );
    clearAuthCookies(failRes);
    return failRes;
  }

  const data = await upstream.text();
  const upstreamRequestId = upstream.headers.get("X-Request-ID") || requestId;
  return new NextResponse(data, {
    status: upstream.status,
    headers: {
      "Content-Type":
        upstream.headers.get("Content-Type") || "application/json",
      ...(upstreamRequestId ? { "X-Request-ID": upstreamRequestId } : {}),
    },
  });
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
