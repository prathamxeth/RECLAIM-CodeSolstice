import { NextRequest, NextResponse } from "next/server";
import { attachRefreshedCookies, forwardVoiceRequest } from "@/lib/bffVoiceProxy";

export async function POST(req: NextRequest) {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      {
        detail: {
          code: "invalid_multipart_payload",
          message: "Expected multipart/form-data audio upload.",
          recoverable: false,
        },
      },
      { status: 400 }
    );
  }

  const forwarded = await forwardVoiceRequest(
    req,
    "/api/v1/voice/transcribe",
    (token, requestId, signal) => ({
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Request-ID": requestId,
      },
      body: formData,
      signal,
    })
  );

  if (forwarded instanceof NextResponse) {
    return forwarded;
  }

  const body = await forwarded.upstream.text();
  const headers: Record<string, string> = {
    "Content-Type":
      forwarded.upstream.headers.get("Content-Type") || "application/json",
    "X-Request-ID": forwarded.requestId,
  };
  const retryAfter = forwarded.upstream.headers.get("Retry-After");
  if (retryAfter) {
    headers["Retry-After"] = retryAfter;
  }

  const res = new NextResponse(body, {
    status: forwarded.upstream.status,
    headers,
  });
  return attachRefreshedCookies(res, forwarded.refreshedTokens);
}
