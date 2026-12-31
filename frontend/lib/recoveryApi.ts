import type { ActionStatus } from "@/types/api";

export type AnalysisStage =
  | "understanding"
  | "retrieving"
  | "organizing"
  | "ready";

export interface RecoverySource {
  title: string;
  url: string;
  excerpt?: string;
}

export interface RecoveryActionItem {
  id: string;
  title: string;
  completed: boolean;
  status?: ActionStatus;
  blocked?: boolean;
  blocked_reason?: string | null;
  was_helpful?: boolean | null;
  outcome_note?: string | null;
  explanation?: string;
  sources?: RecoverySource[];
}

export interface RecoveryPlanResponse {
  id: string;
  title: string;
  summary?: string;
  status?: "active" | "resolved";
  createdAt?: string;
  stage: AnalysisStage;
  actions: RecoveryActionItem[];
  isDevFixture?: boolean;
}

export const DEV_LAPTOP_CRASH_FIXTURE: RecoveryPlanResponse = {
  id: "dev-fixture-laptop-crash",
  title: "Laptop crashed before submission",
  summary:
    "Immediate steps to recover your work, secure an alternate device, and communicate with your instructor.",
  status: "active",
  createdAt: new Date().toISOString(),
  stage: "ready",
  isDevFixture: true,
  actions: [
    {
      id: "1",
      title: "Check cloud storage",
      completed: false,
      explanation:
        "Most editors and cloud drives auto-save recent versions even if your local machine shuts down unexpectedly.",
    },
    {
      id: "2",
      title: "Search shared chats",
      completed: false,
      explanation:
        "Check email drafts, messaging apps, or teammate chats for earlier copies or screenshots of your work.",
    },
    {
      id: "3",
      title: "Email your professor",
      completed: false,
      blocked: true,
      explanation:
        "Once you know what files remain, send a concise note explaining the hardware failure and your recovery status.",
    },
  ],
};

export async function analyzeSituation(
  description: string,
  signal?: AbortSignal
): Promise<RecoveryPlanResponse> {
  const response = await fetch("/api/proxy/situations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: description.slice(0, 80), description }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`API responded with status ${response.status}`);
  }

  return (await response.json()) as RecoveryPlanResponse;
}

function isSafeHttpUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function sendFollowUpQuestion(
  situationId: string,
  question: string,
  signal?: AbortSignal
): Promise<{ answer: string; sources?: RecoverySource[] }> {
  const response = await fetch(
    `/api/proxy/situations/${encodeURIComponent(situationId)}/follow-up`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
      signal,
    }
  );

  if (!response.ok) {
    throw new Error(`API responded with status ${response.status}`);
  }

  const data = (await response.json()) as {
    answer: string;
    sources?: Array<RecoverySource & { snippet?: string }>;
  };
  const safeSources = Array.isArray(data.sources)
    ? data.sources
        .filter((src) => src && typeof src.title === "string" && isSafeHttpUrl(src.url))
        .map((src) => ({
          title: src.title,
          url: src.url,
          ...(src.excerpt || src.snippet ? { excerpt: src.excerpt ?? src.snippet } : {}),
        }))
    : undefined;
  return {
    answer: data.answer,
    ...(safeSources ? { sources: safeSources } : {}),
  };
}
