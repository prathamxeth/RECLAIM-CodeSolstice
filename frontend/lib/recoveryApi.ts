import { followUpSituation } from '../services/recovery';
import { createSituation } from '../services/situations';
import type { ActionSourceRead, RecoveryPlanRead, SituationDetail } from '../types/api';

export type AnalysisStage =
  | "understanding"
  | "retrieving"
  | "organizing"
  | "ready";

export interface RecoverySource {
  id?: string;
  source_id?: string | null;
  title: string;
  url: string;
  excerpt?: string;
  snippet?: string;
  publisher?: string | null;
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

function isSafeHttpUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeRecoverySources(rawSources?: ActionSourceRead[] | null): RecoverySource[] | undefined {
  if (!Array.isArray(rawSources) || rawSources.length === 0) return undefined;
  const normalized: RecoverySource[] = [];
  for (const src of rawSources) {
    if (!src || typeof src.title !== "string" || !src.title.trim()) continue;
    if (!isSafeHttpUrl(src.url)) continue;
    const text = (src.excerpt ?? src.snippet ?? "").trim() || undefined;
    normalized.push({
      ...(src.id ? { id: src.id } : {}),
      ...(src.source_id ? { source_id: src.source_id } : {}),
      title: src.title.trim(),
      url: src.url.trim(),
      ...(text ? { excerpt: text, snippet: text } : {}),
      ...(src.publisher ? { publisher: src.publisher } : {}),
    });
  }
  return normalized.length ? normalized : undefined;
}

function mapPlanToActions(plan: RecoveryPlanRead | null): RecoveryActionItem[] {
  if (!plan) return [];
  return plan.actions.map((action) => ({
    id: action.id,
    title: action.title,
    completed: action.status === "completed",
    blocked: action.status === "blocked",
    explanation: action.description || undefined,
    sources: normalizeRecoverySources(action.sources),
  }));
}

function mapSituationToPlanResponse(detail: SituationDetail): RecoveryPlanResponse {
  return {
    id: detail.id,
    title: detail.title,
    summary: detail.latest_plan?.summary,
    status: detail.status === "resolved" ? "resolved" : "active",
    createdAt: detail.created_at,
    stage: "ready",
    actions: mapPlanToActions(detail.latest_plan),
  };
}

export async function analyzeSituation(
  description: string,
  category: string,
  urgency: string,
  signal?: AbortSignal
): Promise<RecoveryPlanResponse> {
  const detail = await createSituation(
    {
      title: description.trim().slice(0, 80) || "Untitled situation",
      description: description.trim(),
      category,
      urgency,
    },
    signal
  );
  return mapSituationToPlanResponse(detail);
}

export async function sendFollowUpQuestion(
  situationId: string,
  question: string,
  signal?: AbortSignal
): Promise<{ answer: string; sources?: RecoverySource[] }> {
  const response = await followUpSituation(situationId, { question }, signal);
  return {
    answer: response.answer,
    sources: normalizeRecoverySources(response.sources),
  };
}
