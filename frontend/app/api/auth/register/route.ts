import { NextRequest, NextResponse } from "next/server";
import { BACKEND_URL, isSameOrigin, setAuthCookies } from "@/lib/bffAuth";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ detail: "Invalid origin" }, { status: 403 });
  }

  const body = await req.json();
  const upstream = await fetch(`${BACKEND_URL}/api/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    return NextResponse.json(data, { status: upstream.status });
  }

  const res = NextResponse.json({ ok: true }, { status: 201 });
  if (data.access_token && data.refresh_token) {
    setAuthCookies(res, data.access_token, data.refresh_token);
  }
  return res;
}
