import { NextResponse } from "next/server";
import {
  BACKEND_URL,
  clearAuthCookies,
  getTokens,
  setAuthCookies,
} from "@/lib/bffAuth";

export async function GET() {
  const { accessToken, refreshToken } = await getTokens();
  if (!accessToken && !refreshToken) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  let activeToken = accessToken;
  let refreshedTokens: { access_token: string; refresh_token: string } | null = null;

  if (!activeToken && refreshToken) {
    const refreshRes = await fetch(`${BACKEND_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!refreshRes.ok) {
      const failRes = NextResponse.json({ authenticated: false }, { status: 401 });
      clearAuthCookies(failRes);
      return failRes;
    }
    refreshedTokens = (await refreshRes.json()) as {
      access_token: string;
      refresh_token: string;
    };
    activeToken = refreshedTokens.access_token;
  }

  let upstream = await fetch(`${BACKEND_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${activeToken}` },
  });

  if (upstream.status === 401 && refreshToken && !refreshedTokens) {
    const refreshRes = await fetch(`${BACKEND_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!refreshRes.ok) {
      const failRes = NextResponse.json({ authenticated: false }, { status: 401 });
      clearAuthCookies(failRes);
      return failRes;
    }
    refreshedTokens = (await refreshRes.json()) as {
      access_token: string;
      refresh_token: string;
    };
    upstream = await fetch(`${BACKEND_URL}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${refreshedTokens.access_token}` },
    });
  }

  if (!upstream.ok) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const user = await upstream.json();
  const res = NextResponse.json({ authenticated: true, user });
  if (refreshedTokens) {
    setAuthCookies(res, refreshedTokens.access_token, refreshedTokens.refresh_token);
  }
  return res;
}
