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
  blocked?: boolean;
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
  const apiBase =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  const response = await fetch(`${apiBase}/api/v1/situations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`API responded with status ${response.status}`);
  }

  return (await response.json()) as RecoveryPlanResponse;
}

export async function sendFollowUpQuestion(
  situationId: string,
  question: string,
  signal?: AbortSignal
): Promise<{ answer: string; sources?: RecoverySource[] }> {
  const apiBase =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  const response = await fetch(
    `${apiBase}/api/v1/situations/${encodeURIComponent(situationId)}/follow-up`,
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

  return (await response.json()) as {
    answer: string;
    sources?: RecoverySource[];
  };
}
