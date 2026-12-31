import { NextRequest, NextResponse } from "next/server";
import {
  BACKEND_URL,
  clearAuthCookies,
  getTokens,
  isSameOrigin,
} from "@/lib/bffAuth";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ detail: "Invalid origin" }, { status: 403 });
  }

  const { refreshToken } = await getTokens();
  if (refreshToken) {
    await fetch(`${BACKEND_URL}/api/v1/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    }).catch(() => {});
  }

  const res = NextResponse.json({ ok: true });
  clearAuthCookies(res);
  return res;
}
