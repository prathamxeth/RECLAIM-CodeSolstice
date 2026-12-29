import crypto from "node:crypto";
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

  const upstream = await fetch(`${AI_SERVICE_URL}/api/v1/ai/analyze/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(AI_SERVICE_API_KEY
        ? { Authorization: `Bearer ${AI_SERVICE_API_KEY}` }
        : {}),
    },
    body: JSON.stringify({ situation: situationText }),
    signal: req.signal,
  });

  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { detail: "ai_service_unavailable" },
      { status: 503 }
    );
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let buffer = "";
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
            const event = JSON.parse(line.slice(5).trim()) as {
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
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify(persistedEvent)}\n\n`)
              );
            } else {
              controller.enqueue(encoder.encode(`${block}\n\n`));
            }
          }
        }
      } finally {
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
