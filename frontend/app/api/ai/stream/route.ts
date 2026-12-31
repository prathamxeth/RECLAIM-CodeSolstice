import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { BACKEND_URL, getTokens, isSameOrigin } from "@/lib/bffAuth";
import {
  classifyProxyFetchError,
  createUpstreamSignal,
} from "@/lib/bffProxyUtils";

export const maxDuration = 60;

const AI_SERVICE_URL = process.env.AI_SERVICE_URL?.trim() || "";
const AI_SERVICE_API_KEY = process.env.AI_SERVICE_API_KEY || "";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ detail: "Invalid origin" }, { status: 403 });
  }

  const { accessToken } = await getTokens();
  if (!accessToken) {
    return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
  }

  if (!AI_SERVICE_URL) {
    return NextResponse.json(
      { detail: "ai_service_not_configured" },
      { status: 503 }
    );
  }

  const totalDeadlineMs = 52_000;
  const startedAt = Date.now();

  let authCheck: Response;
  const authSignal = createUpstreamSignal(
    req.signal,
    Math.min(10_000, totalDeadlineMs)
  );
  try {
    authCheck = await fetch(`${BACKEND_URL}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: authSignal.signal,
    });
  } catch (err) {
    const classified = classifyProxyFetchError(
      err,
      req.signal.aborted,
      authSignal.didTimeout()
    );
    return NextResponse.json(
      { detail: classified.code, message: classified.message },
      { status: classified.status }
    );
  } finally {
    authSignal.cleanup();
  }
  if (authCheck.status === 401 || authCheck.status === 403) {
    return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
  }
  if (!authCheck.ok) {
    return NextResponse.json(
      { detail: "auth_verification_unavailable" },
      { status: authCheck.status >= 500 ? authCheck.status : 502 }
    );
  }

  const rawBody = await req.text();
  let situationText = "";
  let idempotencyKey = "";
  try {
    const parsed = JSON.parse(rawBody) as {
      situation?: string;
      idempotency_key?: string;
    };
    situationText = parsed.situation ?? "";
    idempotencyKey = parsed.idempotency_key || crypto.randomUUID();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON" }, { status: 400 });
  }

  let upstream: Response;
  const remainingMs = Math.max(5_000, totalDeadlineMs - (Date.now() - startedAt));
  const upstreamSignal = createUpstreamSignal(req.signal, remainingMs);
  try {
    upstream = await fetch(`${AI_SERVICE_URL}/api/v1/ai/analyze/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(AI_SERVICE_API_KEY
          ? { Authorization: `Bearer ${AI_SERVICE_API_KEY}` }
          : {}),
      },
      body: JSON.stringify({ situation: situationText }),
      signal: upstreamSignal.signal,
    });
  } catch (err) {
    upstreamSignal.cleanup();
    const classified = classifyProxyFetchError(
      err,
      req.signal.aborted,
      upstreamSignal.didTimeout()
    );
    return NextResponse.json(
      { detail: classified.code, message: classified.message },
      { status: classified.status }
    );
  }

  if (!upstream.ok || !upstream.body) {
    upstreamSignal.cleanup();
    return NextResponse.json(
      { detail: "ai_service_unavailable" },
      { status: upstream.status >= 500 ? upstream.status : 503 }
    );
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let buffer = "";
      let terminalEmitted = false;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            const line = block.trim();
            if (!line.startsWith("data:")) continue;
            let event: {
              stage: string;
              plan?: {
                title?: string;
                summary?: string;
                explanation?: string;
                sources?: unknown[];
                actions?: {
                  title: string;
                  explanation?: string;
                  description?: string;
                  priority?: number;
                  sources?: unknown[];
                }[];
              };
            };
            try {
              event = JSON.parse(line.slice(5).trim());
            } catch {
              continue;
            }

            if (event.stage === "ready" && event.plan) {
              const actions = (event.plan.actions ?? []).map((a, idx) => ({
                title: a.title,
                description: a.description ?? a.explanation ?? "",
                priority: a.priority ?? idx + 1,
                position: idx + 1,
                sources: a.sources ?? [],
              }));

              const persistRes = await fetch(
                `${BACKEND_URL}/api/v1/situations/persist-plan`,
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${accessToken}`,
                  },
                  body: JSON.stringify({
                    idempotency_key: idempotencyKey,
                    title: event.plan.title || situationText.slice(0, 80),
                    description: situationText,
                    plan_title: event.plan.title || "Recovery Plan",
                    summary: event.plan.summary ?? "",
                    explanation: event.plan.explanation ?? null,
                    sources: event.plan.sources ?? [],
                    actions,
                  }),
                }
              );

              if (!persistRes.ok) {
                terminalEmitted = true;
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      stage: "unavailable",
                      message: "Failed to persist recovery plan.",
                    })}\n\n`
                  )
                );
                continue;
              }

              const persisted = await persistRes.json();
              const persistedEvent = {
                stage: "ready",
                plan: {
                  ...event.plan,
                  id: persisted.id,
                  situation: persisted,
                },
              };
              terminalEmitted = true;
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify(persistedEvent)}\n\n`)
              );
            } else {
              if (event.stage === "unavailable" || event.stage === "error") {
                terminalEmitted = true;
              }
              controller.enqueue(encoder.encode(`${block}\n\n`));
            }
          }
        }
        if (!terminalEmitted && !req.signal.aborted) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                stage: "unavailable",
                message: "Analysis stream ended unexpectedly.",
              })}\n\n`
            )
          );
        }
      } catch {
        if (!terminalEmitted && !req.signal.aborted) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                stage: "unavailable",
                message: "Analysis stream interrupted.",
              })}\n\n`
            )
          );
        }
      } finally {
        upstreamSignal.cleanup();
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
