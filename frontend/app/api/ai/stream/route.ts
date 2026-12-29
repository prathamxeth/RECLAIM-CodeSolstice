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
  try {
    const parsed = JSON.parse(rawBody) as { situation?: string };
    situationText = parsed.situation ?? "";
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
    body: rawBody,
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
                actions?: { title: string; explanation?: string }[];
              };
            };

            if (event.stage === "ready" && event.plan) {
              // Persist situation + actions once through Sumit's authoritative backend
              const sitRes = await fetch(`${BACKEND_URL}/api/v1/situations`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${accessToken}`,
                },
                body: JSON.stringify({
                  title: event.plan.title || situationText.slice(0, 80),
                  description: situationText,
                }),
              });

              if (!sitRes.ok) {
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

              const created = (await sitRes.json()) as { id: string };
              for (const action of event.plan.actions ?? []) {
                await fetch(
                  `${BACKEND_URL}/api/v1/situations/${created.id}/actions`,
                  {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${accessToken}`,
                    },
                    body: JSON.stringify({
                      title: action.title,
                      description: action.explanation ?? "",
                    }),
                  }
                ).catch(() => {});
              }

              const persistedEvent = {
                stage: "ready",
                plan: { ...event.plan, id: created.id },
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
