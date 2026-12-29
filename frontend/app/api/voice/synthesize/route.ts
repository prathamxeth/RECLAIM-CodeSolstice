import { NextRequest, NextResponse } from "next/server";
import {
  attachRefreshedCookies,
  forwardVoiceRequest,
  VOICE_BFF_TIMEOUT_MS,
  VOICE_LONG_TTS_BFF_TIMEOUT_MS,
} from "@/lib/bffVoiceProxy";

const SARVAM_TTS_SINGLE_SEGMENT_MAX_CHARS = 2500;

export async function POST(req: NextRequest) {
  let payload: { text?: unknown; language_code?: unknown };
  try {
    payload = (await req.json()) as { text?: unknown; language_code?: unknown };
  } catch {
    return NextResponse.json(
      {
        detail: {
          code: "invalid_json",
          message: "Expected JSON body for speech synthesis.",
          recoverable: false,
        },
      },
      { status: 400 }
    );
  }

  if (typeof payload.text !== "string" || !payload.text.trim()) {
    return NextResponse.json(
      {
        detail: {
          code: "empty_synthesis_text",
          message: "Text to synthesize must not be blank.",
          recoverable: false,
        },
      },
      { status: 422 }
    );
  }

  const bodyText = JSON.stringify({
    text: payload.text,
    ...(typeof payload.language_code === "string" && payload.language_code.trim()
      ? { language_code: payload.language_code.trim() }
      : {}),
  });

  const timeoutMs =
    payload.text.trim().length > SARVAM_TTS_SINGLE_SEGMENT_MAX_CHARS
      ? VOICE_LONG_TTS_BFF_TIMEOUT_MS
      : VOICE_BFF_TIMEOUT_MS;

  const forwarded = await forwardVoiceRequest(
    req,
    "/api/v1/voice/synthesize",
    (token, requestId, signal) => ({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-Request-ID": requestId,
      },
      body: bodyText,
      signal,
    }),
    timeoutMs
  );

  if (forwarded instanceof NextResponse) {
    return forwarded;
  }

  if (!forwarded.upstream.ok) {
    const errorText = await forwarded.upstream.text();
    const headers: Record<string, string> = {
      "Content-Type":
        forwarded.upstream.headers.get("Content-Type") || "application/json",
      "X-Request-ID": forwarded.requestId,
    };
    const retryAfter = forwarded.upstream.headers.get("Retry-After");
    if (retryAfter) {
      headers["Retry-After"] = retryAfter;
    }
    const res = new NextResponse(errorText, {
      status: forwarded.upstream.status,
      headers,
    });
    return attachRefreshedCookies(res, forwarded.refreshedTokens);
  }

  const audioBuffer = await forwarded.upstream.arrayBuffer();
  const res = new NextResponse(audioBuffer, {
    status: forwarded.upstream.status,
    headers: {
      "Content-Type":
        forwarded.upstream.headers.get("Content-Type") || "audio/wav",
      "X-Request-ID": forwarded.requestId,
      "Cache-Control": "no-store",
    },
  });
  return attachRefreshedCookies(res, forwarded.refreshedTokens);
}
