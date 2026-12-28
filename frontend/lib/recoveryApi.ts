export type AnalysisStage =
  | "understanding"
  | "retrieving"
  | "organizing"
  | "ready";

export interface RecoveryActionItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface RecoveryPlanResponse {
  id: string;
  title: string;
  stage: AnalysisStage;
  actions: RecoveryActionItem[];
  isDevFixture?: boolean;
}

export const DEV_LAPTOP_CRASH_FIXTURE: RecoveryPlanResponse = {
  id: "dev-fixture-laptop-crash",
  title: "Laptop crashed before submission",
  stage: "ready",
  isDevFixture: true,
  actions: [
    { id: "1", title: "Check cloud storage", completed: false },
    { id: "2", title: "Search shared chats", completed: false },
    { id: "3", title: "Email your professor", completed: false },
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
