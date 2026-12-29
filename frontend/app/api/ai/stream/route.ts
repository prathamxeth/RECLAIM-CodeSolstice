import { NextRequest, NextResponse } from "next/server";
import { BACKEND_URL, getTokens, isSameOrigin } from "@/lib/bffAuth";

const AI_SERVICE_URL =
  process.env.AI_SERVICE_URL || "https://reclaim-codesolstice-bx5l.onrender.com";
const AI_SERVICE_API_KEY = process.env.AI_SERVICE_API_KEY || "";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ detail: "Invalid origin" }, { status: 403 });
  }

  const { accessToken } = await getTokens();
  if (!accessToken) {
    return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
  }

  const authCheck = await fetch(`${BACKEND_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!authCheck.ok) {
    return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
  }

  const body = await req.text();
  const upstream = await fetch(`${AI_SERVICE_URL}/api/v1/ai/analyze/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(AI_SERVICE_API_KEY
        ? { Authorization: `Bearer ${AI_SERVICE_API_KEY}` }
        : {}),
    },
    body,
    signal: req.signal,
  });

  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { detail: "ai_service_unavailable" },
      { status: 503 }
    );
  }

  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
