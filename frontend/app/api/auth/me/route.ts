import { NextResponse } from "next/server";
import { BACKEND_URL, getTokens } from "@/lib/bffAuth";

export async function GET() {
  const { accessToken } = await getTokens();
  if (!accessToken) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const upstream = await fetch(`${BACKEND_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!upstream.ok) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const user = await upstream.json();
  return NextResponse.json({ authenticated: true, user });
}
