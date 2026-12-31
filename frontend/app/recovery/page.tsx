"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { AnalysisPixelMatrix } from "@/components/AnalysisPixelMatrix";
import { Spark3D } from "@/components/spark/Spark3D";
import { SparkCheckIn } from "@/components/spark/SparkCheckIn";
import { RecoveryFeedback } from "@/components/spark/RecoveryFeedback";
import { RecoveryProgress } from "@/components/motion/RecoveryProgress";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";
import { AccountMenu } from "@/components/AccountMenu";
import { VoiceComposer } from "@/components/voice/VoiceComposer";
import { VoicePlayback } from "@/components/voice/VoicePlayback";
import { ResponseReveal } from "@/components/motion/ResponseReveal";
import { CompletionSpark } from "@/components/motion/CompletionSpark";
import {
  ConversationTurnList,
  type ConversationTurn,
} from "@/components/recovery/ConversationTurnList";
import {
  buildNextStepSpeechText,
  selectNextAction,
} from "@/lib/recoveryNextStep";
import { isCanonicalUuid } from "@/lib/uuidGuard";
import { getFollowUpErrorMessage } from "@/lib/followUpErrors";
import {
  getSupportiveAcknowledgment,
  loadSavedMood,
  saveMood,
} from "@/lib/emotionalSupport";
import type { SparkMood } from "@/lib/sparkMotion";
import { blurToFocus, PETERIK_EASE, softFadeUp } from "@/lib/motion";
import {
  DEV_LAPTOP_CRASH_FIXTURE,
  sendFollowUpQuestion,
  type RecoveryPlanResponse,
} from "@/lib/recoveryApi";
import {
  listConversationMessages,
  resolveLogicalTurnState,
  sendConversationMessage,
  type LogicalTurnState,
} from "@/services/conversation";
import { replanRecovery, updateActionStatus } from "@/services/recovery";
import { resolveSituation } from "@/services/situations";
import type { ActionSourceRead, ActionStatus, SituationResolveRequest } from "@/types/api";

function mapConversationSources(sources?: ActionSourceRead[] | null) {
  if (!Array.isArray(sources)) return [];
  return sources.map((s) => ({
    title: s.title ?? undefined,
    url: s.url ?? undefined,
    excerpt: s.excerpt ?? s.snippet ?? undefined,
    provenance: s.provenance ?? undefined,
  }));
}

const PLAN_STORAGE_KEY = "reclaim_active_plan";

export default function RecoveryPage() {
  const router = useRouter();
  const { locale, messages } = useLocale();
  const reducedMotion = useReducedMotion();
  const abortRef = useRef<AbortController | null>(null);

  const [plan, setPlan] = useState<RecoveryPlanResponse | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [followUp, setFollowUp] = useState("");
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [followUpAnswer, setFollowUpAnswer] = useState<string | null>(null);
  const [followUpSources, setFollowUpSources] = useState<
    Array<{ title?: string; url?: string; snippet?: string; excerpt?: string }>
  >([]);
  const [sparkActionId, setSparkActionId] = useState<string | null>(null);
  const [conversationTurns, setConversationTurns] = useState<ConversationTurn[]>([]);
  const [mood, setMood] = useState<SparkMood | null>(null);
  const [viewFullPlan, setViewFullPlan] = useState(false);
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [showResolutionConfirm, setShowResolutionConfirm] = useState(false);
  const [pendingActionIds, setPendingActionIds] = useState<Record<string, boolean>>({});
  const [outcomeNotes, setOutcomeNotes] = useState<Record<string, string>>({});
  const [showReplanPanel, setShowReplanPanel] = useState(false);
  const [replanFeedback, setReplanFeedback] = useState("");
  const [replanning, setReplanning] = useState(false);
  const [replanError, setReplanError] = useState<string | null>(null);
  const logicalTurnRef = useRef<LogicalTurnState | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMood(loadSavedMood());
      try {
        const raw = sessionStorage.getItem(PLAN_STORAGE_KEY);
        if (raw) {
          setPlan(JSON.parse(raw) as RecoveryPlanResponse);
        } else if (process.env.NODE_ENV === "development") {
          setPlan(DEV_LAPTOP_CRASH_FIXTURE);
        }
      } catch {
        // sessionStorage unavailable
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const id = plan?.id;
    if (!id || id === "dev-laptop-crash-fixture" || !isCanonicalUuid(id)) return;
    let cancelled = false;
    (async () => {
      try {
        const [sitRes, ciRes, messages] = await Promise.all([
          fetch(`/api/proxy/situations/${id}`),
          fetch(`/api/proxy/situations/${id}/check-ins`),
          listConversationMessages(id).catch(() => null),
        ]);
        if (!cancelled && sitRes.ok) {
          const detail = await sitRes.json();
          if (detail?.latest_plan) {
            setPlan((prev) =>
              prev
                ? {
                    ...prev,
                    status: detail.status ?? prev.status,
                    summary: detail.latest_plan.summary ?? prev.summary,
                    actions: Array.isArray(detail.latest_plan.actions)
                      ? detail.latest_plan.actions.map((a: { id: string; title: string; status?: string; explanation?: string; sources?: [] }) => ({
                          id: a.id,
                          title: a.title,
                          completed: a.status === "completed",
                          explanation: a.explanation,
                          sources: a.sources,
                        }))
                      : prev.actions,
                  }
                : prev
            );
          }
        }
        if (!cancelled && ciRes.ok) {
          const checkIns = (await ciRes.json()) as Array<{ mood: SparkMood }>;
          if (Array.isArray(checkIns) && checkIns.length > 0) {
            setMood(checkIns[0].mood);
            saveMood(checkIns[0].mood, id);
          }
        }
        if (!cancelled && Array.isArray(messages)) {
          setConversationTurns(
            messages.map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              citations: mapConversationSources(m.sources),
              clarification: m.clarification ?? undefined,
              suggestedNextStep: m.suggested_next_milestone ?? undefined,
            }))
          );
        }
      } catch {
        // preserve recovery access if hydration fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [plan?.id]);

  const toggleAction = async (id: string) => {
    if (!plan || pendingActionIds[id]) return;
    const target = plan.actions.find((a) => a.id === id);
    if (!target) return;
    const nextCompleted = !target.completed;
    const nextStatus: ActionStatus = nextCompleted ? "completed" : "pending";
    const prevPlan = plan;
    const next: RecoveryPlanResponse = {
      ...plan,
      actions: plan.actions.map((a) =>
        a.id === id ? { ...a, completed: nextCompleted, status: nextStatus, blocked: false } : a
      ),
    };
    setPlan(next);
    try {
      sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // sessionStorage unavailable
    }

    if (plan.isDevFixture) {
      if (nextCompleted) {
        setSparkActionId(id);
        setTimeout(() => setSparkActionId(null), 550);
      }
      return;
    }
    if (!isCanonicalUuid(id)) {
      setPlan(prevPlan);
      return;
    }

    setPendingActionIds((prev) => ({ ...prev, [id]: true }));
    try {
      const updated = await updateActionStatus(id, { status: nextStatus });
      setPlan((current) => {
        if (!current) return current;
        const synced: RecoveryPlanResponse = {
          ...current,
          actions: current.actions.map((a) =>
            a.id === id
              ? {
                  ...a,
                  completed: updated.status === "completed",
                  status: updated.status as ActionStatus,
                  was_helpful: updated.was_helpful ?? a.was_helpful,
                  outcome_note: updated.outcome_note ?? a.outcome_note,
                  blocked: updated.status === "blocked",
                  blocked_reason: updated.blocked_reason ?? a.blocked_reason,
                }
              : a
          ),
        };
        try {
          sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(synced));
        } catch {
          // sessionStorage unavailable
        }
        return synced;
      });
      if (nextCompleted) {
        setSparkActionId(id);
        setTimeout(() => setSparkActionId(null), 550);
      }
    } catch {
      setPlan(prevPlan);
      try {
        sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(prevPlan));
      } catch {
        // sessionStorage unavailable
      }
    } finally {
      setPendingActionIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleActionOutcome = async (
    id: string,
    status: ActionStatus,
    wasHelpful: boolean | null
  ) => {
    if (!plan || pendingActionIds[id]) return;
    const target = plan.actions.find((a) => a.id === id);
    if (!target) return;
    const prevPlan = plan;
    const nextCompleted = status === "completed";
    const next: RecoveryPlanResponse = {
      ...plan,
      actions: plan.actions.map((a) =>
        a.id === id
          ? {
              ...a,
              completed: nextCompleted,
              status,
              was_helpful: wasHelpful,
              blocked: status === "blocked",
            }
          : a
      ),
    };
    setPlan(next);
    try {
      sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // sessionStorage unavailable
    }

    if (plan.isDevFixture) {
      if (nextCompleted) {
        setSparkActionId(id);
        setTimeout(() => setSparkActionId(null), 550);
      }
      return;
    }
    if (!isCanonicalUuid(id)) {
      setPlan(prevPlan);
      return;
    }

    setPendingActionIds((prev) => ({ ...prev, [id]: true }));
    try {
      const updated = await updateActionStatus(id, {
        status,
        was_helpful: wasHelpful,
      });
      setPlan((current) => {
        if (!current) return current;
        const synced: RecoveryPlanResponse = {
          ...current,
          actions: current.actions.map((a) =>
            a.id === id
              ? {
                  ...a,
                  completed: updated.status === "completed",
                  status: updated.status as ActionStatus,
                  was_helpful: updated.was_helpful ?? wasHelpful,
                  outcome_note: updated.outcome_note ?? a.outcome_note,
                  blocked: updated.status === "blocked",
                  blocked_reason: updated.blocked_reason ?? a.blocked_reason,
                }
              : a
          ),
        };
        try {
          sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(synced));
        } catch {
          // sessionStorage unavailable
        }
        return synced;
      });
      if (nextCompleted) {
        setSparkActionId(id);
        setTimeout(() => setSparkActionId(null), 550);
      }
    } catch {
      setPlan(prevPlan);
      try {
        sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(prevPlan));
      } catch {
        // sessionStorage unavailable
      }
    } finally {
      setPendingActionIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleSaveOutcomeNote = async (id: string) => {
    if (!plan || pendingActionIds[id]) return;
    const rawNote = outcomeNotes[id] ?? "";
    const trimmed = rawNote.trim().slice(0, 1000);
    const notePayload = trimmed.length > 0 ? trimmed : null;
    const prevPlan = plan;
    const next: RecoveryPlanResponse = {
      ...plan,
      actions: plan.actions.map((a) =>
        a.id === id ? { ...a, outcome_note: notePayload } : a
      ),
    };
    setPlan(next);
    try {
      sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // sessionStorage unavailable
    }
    if (plan.isDevFixture || !isCanonicalUuid(id)) return;

    setPendingActionIds((prev) => ({ ...prev, [id]: true }));
    try {
      const updated = await updateActionStatus(id, { outcome_note: notePayload });
      setPlan((current) => {
        if (!current) return current;
        const synced: RecoveryPlanResponse = {
          ...current,
          actions: current.actions.map((a) =>
            a.id === id
              ? { ...a, outcome_note: updated.outcome_note ?? notePayload }
              : a
          ),
        };
        try {
          sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(synced));
        } catch {
          // sessionStorage unavailable
        }
        return synced;
      });
    } catch {
      setPlan(prevPlan);
    } finally {
      setPendingActionIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleReplanSubmit = async () => {
    if (!plan || replanning) return;
    const trimmed = replanFeedback.trim().slice(0, 2000);
    setReplanning(true);
    setReplanError(null);
    try {
      if (plan.isDevFixture || !isCanonicalUuid(plan.id)) {
        setShowReplanPanel(false);
        setReplanFeedback("");
        return;
      }
      const replanned = await replanRecovery(plan.id, {
        user_feedback: trimmed.length > 0 ? trimmed : undefined,
      });
      const mappedActions = (replanned.actions ?? []).map((a) => ({
        id: a.id,
        title: a.title,
        completed: a.status === "completed",
        status: a.status as ActionStatus,
        blocked: a.status === "blocked",
        blocked_reason: a.blocked_reason ?? null,
        was_helpful: a.was_helpful ?? null,
        outcome_note: a.outcome_note ?? null,
        explanation: a.description,
        sources: mapConversationSources(a.sources).map((s) => ({
          title: s.title ?? "",
          url: s.url ?? "",
          excerpt: s.excerpt,
        })),
      }));
      setPlan((current) => {
        if (!current) return current;
        const next: RecoveryPlanResponse = {
          ...current,
          summary: replanned.summary ?? current.summary,
          actions: mappedActions.length > 0 ? mappedActions : current.actions,
        };
        try {
          sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // sessionStorage unavailable
        }
        return next;
      });
      setShowReplanPanel(false);
      setReplanFeedback("");
    } catch {
      setReplanError(
        locale === "hi"
          ? "रिकवरी योजना अपडेट नहीं हो सकी। आपकी वर्तमान योजना सुरक्षित है।"
          : "Could not update the recovery plan. Your current plan is preserved."
      );
    } finally {
      setReplanning(false);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleFollowUpSubmit = async () => {
    const trimmed = followUp.trim();
    if (!trimmed || !plan) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setFollowUpLoading(true);
    setFollowUpError(null);

    try {
      if (plan.isDevFixture || !isCanonicalUuid(plan.id)) {
        const res = await sendFollowUpQuestion(
          plan.id,
          trimmed,
          controller.signal
        );
        setFollowUpAnswer(res.answer);
        setFollowUpSources(res.sources ?? []);
        setConversationTurns((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, role: "user", content: trimmed },
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: res.answer,
            citations: res.sources ?? [],
          },
        ]);
        setFollowUp("");
        return;
      }

      const turnState = resolveLogicalTurnState(logicalTurnRef.current, trimmed);
      logicalTurnRef.current = turnState;

      const res = await sendConversationMessage(
        plan.id,
        {
          content: turnState.trimmedContent,
          language_code: locale,
          idempotency_key: turnState.idempotencyKey,
        },
        controller.signal
      );

      logicalTurnRef.current = null;
      const assistantSources = mapConversationSources(res.assistant_message.sources);
      setFollowUpAnswer(res.assistant_message.content);
      setFollowUpSources(assistantSources);
      setConversationTurns((prev) => [
        ...prev,
        {
          id: res.user_message.id,
          role: res.user_message.role,
          content: res.user_message.content,
          citations: mapConversationSources(res.user_message.sources),
        },
        {
          id: res.assistant_message.id,
          role: res.assistant_message.role,
          content: res.assistant_message.content,
          citations: assistantSources,
          clarification: res.assistant_message.clarification ?? undefined,
          suggestedNextStep:
            res.assistant_message.suggested_next_milestone ?? undefined,
        },
      ]);
      setFollowUp("");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? (err as { status?: number }).status
          : undefined;
      setFollowUpError(getFollowUpErrorMessage(status, locale));
    } finally {
      setFollowUpLoading(false);
    }
  };

  const handleMarkResolved = () => {
    if (!plan) return;
    setFeedbackError(null);
    setShowResolutionConfirm(true);
  };

  const planActions = Array.isArray(plan?.actions) ? plan.actions : [];
  const completedCount = plan
    ? planActions.filter((a) => a.completed).length
    : 0;
  const totalCount = plan ? planActions.length : 0;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const allCompleted = totalCount > 0 && completedCount === totalCount;

  const isDistressed = mood === "anxious" || mood === "overwhelmed";
  const visibleActions =
    plan && isDistressed && !viewFullPlan
      ? planActions.filter((a) => !a.completed).slice(0, 1)
      : planActions;


  return (
    <div className="flex min-h-dvh flex-col justify-between px-6 py-6 sm:px-10 sm:py-8 lg:px-16 lg:py-10">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <Link href="/" aria-label="Back to RECLAIM welcome">
          <Image
            src="/reclaim-wordmark.png"
            alt="RECLAIM"
            width={136}
            height={44}
            priority
            className="h-7 w-auto sm:h-8"
          />
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/intake"
            className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)]"
          >
            {messages.common.newSituation}
          </Link>
          <LanguageSelector />
          <AccountMenu />
        </div>
      </header>

      {/* Main Recovery Workspace */}
      <main className="mx-auto my-auto w-full max-w-5xl py-10 sm:py-12">
        <motion.h1
          initial={reducedMotion ? false : blurToFocus.initial}
          animate={blurToFocus.animate}
          transition={{ duration: 0.45, ease: PETERIK_EASE }}
          className="font-[family-name:var(--font-serif)] text-4xl leading-[1.08] tracking-tight text-[var(--text)] sm:text-5xl"
        >
          One step <span className="italic">at a time.</span>
        </motion.h1>

        {!plan ? (
          <div className="mt-8 space-y-4 border-t border-[var(--border)] pt-6">
            <p className="text-base text-[var(--text-secondary)]">
              No active recovery plan loaded. Start by describing what happened.
            </p>
            <Link
              href="/intake"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-5 py-2.5 text-sm font-medium text-white"
            >
              Describe your situation →
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Situation & Interactive Checklist */}
            <section className="lg:col-span-7">
              <div className="border-b border-[var(--border)] pb-5">
                {plan.isDevFixture && (
                  <p className="mb-2 text-xs font-medium text-[var(--accent-gold)]">
                    DEV FIXTURE — Not genuine AI output
                  </p>
                )}
                <h2 className="text-xl font-semibold text-[var(--text)] sm:text-2xl">
                  {plan.title}
                </h2>
                <div className="mt-3 flex items-center gap-3">
                  <Spark3D
                    state={
                      plan.status === "resolved"
                        ? "resolution"
                        : sparkActionId
                          ? "completion"
                          : followUpLoading
                            ? "understanding"
                            : "welcome"
                    }
                    size="clamp(84px, 12vw, 120px)"
                  />
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {getSupportiveAcknowledgment(mood, plan.title)}
                  </p>
                </div>
                {plan.summary && (
                  <div className="mt-2 space-y-2">
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      {plan.summary}
                    </p>
                    <VoicePlayback text={plan.summary} />
                  </div>
                )}
                {isDistressed && !allCompleted && (
                  <button
                    type="button"
                    onClick={() => setViewFullPlan((prev) => !prev)}
                    className="mt-3 min-h-[44px] text-xs font-medium text-[var(--primary)] underline underline-offset-4"
                  >
                    {viewFullPlan
                      ? messages.recovery.showOneStep
                      : messages.recovery.viewFullPlan}
                  </button>
                )}
                {(() => {
                  const nextAction = plan ? selectNextAction(planActions) : null;
                  const nextSpeech = buildNextStepSpeechText(nextAction);
                  if (!nextAction || !nextSpeech) return null;
                  return (
                    <div className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-3">
                      <p className="text-xs font-medium text-[var(--text-secondary)]">
                        {locale === "hi" ? "आपका अगला कदम" : "Your next step"}:{" "}
                        <span className="text-[var(--text)]">{nextAction.title}</span>
                      </p>
                      <VoicePlayback text={nextSpeech} />
                    </div>
                  );
                })()}

                {/* Completion Progress Bar */}
                <div className="mt-5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span>
                      {completedCount} of {totalCount} actions completed
                    </span>
                    <RecoveryProgress completed={completedCount} total={totalCount} />
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                    <motion.div
                      className="h-full rounded-full bg-[var(--success)]"
                      initial={false}
                      animate={{ width: `${progressPct}%` }}
                      transition={{ duration: 0.32, ease: PETERIK_EASE }}
                    />
                  </div>
                </div>
              </div>

              {!allCompleted && plan.status !== "resolved" && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] py-3">
                  <span className="text-xs text-[var(--text-secondary)]">
                    {locale === "hi"
                      ? "स्थिति सुलझ गई है? आप इसे कभी भी सुलझा हुआ चिह्नित कर सकते हैं।"
                      : "Situation resolved another way? You can mark it resolved anytime."}
                  </span>
                  <button
                    type="button"
                    onClick={handleMarkResolved}
                    className="rounded-full bg-[var(--success)] px-4 py-1.5 text-xs font-medium text-white"
                  >
                    {messages.recovery.markResolved}
                  </button>
                </div>
              )}

              {allCompleted && (
                <div className="border-b border-[var(--border)] py-6 space-y-4">
                  <AnalysisPixelMatrix stage="ready" isIndeterminate={false} />
                  <h3 className="font-[family-name:var(--font-serif)] text-3xl text-[var(--text)]">
                    Look how far <span className="italic">you&apos;ve come.</span>
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {completedCount} of {totalCount} actions completed.
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    {plan.status !== "resolved" && (
                      <button
                        type="button"
                        onClick={handleMarkResolved}
                        className="rounded-full bg-[var(--success)] px-4 py-2 text-xs font-medium text-white"
                      >
                        {messages.recovery.markResolved}
                      </button>
                    )}
                    <Link
                      href="/dashboard"
                      className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text)]"
                    >
                      Return to dashboard
                    </Link>
                    <Link
                      href="/intake"
                      className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text)]"
                    >
                      Start another situation
                    </Link>
                  </div>
                </div>
              )}

              {/* Clean Editorial Checklist Rows */}
              <ul className="divide-y divide-[var(--border)]">
                {visibleActions.map((action) => {
                  const isExpanded = !!expandedIds[action.id];
                  const hasDetails =
                    Boolean(action.explanation) ||
                    (action.sources && action.sources.length > 0);

                  return (
                    <li key={action.id} className="py-4">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => toggleAction(action.id)}
                          role="checkbox"
                          aria-checked={action.completed}
                          className="flex flex-1 items-start gap-3.5 text-left"
                        >
                          <span
                            className={`relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold transition-colors ${
                              action.completed
                                ? "border-[var(--success)] bg-[var(--success)] text-white"
                                : "border-[var(--border)] bg-transparent text-transparent"
                            }`}
                            aria-hidden="true"
                          >
                            ✓
                            <CompletionSpark active={sparkActionId === action.id} />
                          </span>
                          <span className="flex-1">
                            <span
                              className={`block text-base transition-colors ${
                                action.completed
                                  ? "text-[var(--text-secondary)] line-through"
                                  : "text-[var(--text)]"
                              }`}
                            >
                              {action.title}
                            </span>
                            {action.blocked && !action.completed && (
                              <span className="mt-1 inline-block text-xs text-[var(--accent-gold)]">
                                Dependent / blocked
                              </span>
                            )}
                          </span>
                        </button>

                        {hasDetails && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(action.id)}
                            aria-expanded={isExpanded}
                            className="shrink-0 text-xs text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text)]"
                          >
                            {isExpanded ? "Hide" : "Details"}
                          </button>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pl-8.5">
                        <button
                          type="button"
                          disabled={!!pendingActionIds[action.id]}
                          onClick={() => handleActionOutcome(action.id, "completed", true)}
                          aria-pressed={action.status === "completed" && action.was_helpful === true}
                          className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                            action.status === "completed" && action.was_helpful === true
                              ? "border-[var(--success)] bg-[var(--success)]/15 text-[var(--success)] font-medium"
                              : "border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                          }`}
                        >
                          {locale === "hi" ? "मददगार रहा" : "Helpful"}
                        </button>
                        <button
                          type="button"
                          disabled={!!pendingActionIds[action.id]}
                          onClick={() => handleActionOutcome(action.id, "failed", false)}
                          aria-pressed={action.status === "failed"}
                          className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                            action.status === "failed"
                              ? "border-[var(--error)] bg-[var(--error)]/15 text-[var(--error)] font-medium"
                              : "border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                          }`}
                        >
                          {locale === "hi" ? "काम नहीं आया" : "Didn't work"}
                        </button>
                        <button
                          type="button"
                          disabled={!!pendingActionIds[action.id]}
                          onClick={() => handleActionOutcome(action.id, "blocked", null)}
                          aria-pressed={action.status === "blocked"}
                          className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                            action.status === "blocked"
                              ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)] font-medium"
                              : "border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                          }`}
                        >
                          {locale === "hi" ? "अवरुद्ध" : "Blocked"}
                        </button>
                        <button
                          type="button"
                          disabled={!!pendingActionIds[action.id]}
                          onClick={() => handleActionOutcome(action.id, "skipped", null)}
                          aria-pressed={action.status === "skipped"}
                          className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                            action.status === "skipped"
                              ? "border-[var(--text-secondary)] bg-[var(--surface-muted)] text-[var(--text)] font-medium"
                              : "border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                          }`}
                        >
                          {locale === "hi" ? "छोड़ें" : "Skip"}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="mt-2.5 flex items-center gap-2 pl-8.5">
                          <input
                            type="text"
                            maxLength={1000}
                            value={outcomeNotes[action.id] ?? action.outcome_note ?? ""}
                            onChange={(e) =>
                              setOutcomeNotes((prev) => ({
                                ...prev,
                                [action.id]: e.target.value,
                              }))
                            }
                            placeholder={
                              locale === "hi"
                                ? "वैकल्पिक परिणाम नोट (अधिकतम 1000 अक्षर)..."
                                : "Optional outcome note (max 1000 chars)..."
                            }
                            className="flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs text-[var(--text)] placeholder:text-[var(--text-secondary)]"
                          />
                          <button
                            type="button"
                            disabled={!!pendingActionIds[action.id]}
                            onClick={() => handleSaveOutcomeNote(action.id)}
                            className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--text)] hover:bg-[var(--surface-muted)]"
                          >
                            {locale === "hi" ? "सहेजें" : "Save note"}
                          </button>
                        </div>
                      )}

                      {isExpanded && hasDetails && (
                        <div className="mt-3 pl-8.5 text-sm text-[var(--text-secondary)] space-y-2">
                          {action.explanation && <p>{action.explanation}</p>}
                          {action.sources && action.sources.length > 0 && (
                            <div className="space-y-1 pt-1">
                              <p className="text-xs font-medium text-[var(--text)]">
                                Sources
                              </p>
                              {action.sources.map((src, i) => (
                                <a
                                  key={`${src.url}-${i}`}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block text-xs text-[var(--primary)] underline underline-offset-4"
                                >
                                  {src.title}
                                  {src.excerpt ? ` — ${src.excerpt}` : ""}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              {plan.status !== "resolved" && (
                <div className="mt-4 border-t border-[var(--border)] pt-4">
                  {!showReplanPanel ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[var(--text-secondary)]">
                        {locale === "hi"
                          ? "क्या कोई कदम काम नहीं आया या स्थिति बदल गई?"
                          : "Need a different approach based on what happened?"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplanError(null);
                          setShowReplanPanel(true);
                        }}
                        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-muted)]"
                      >
                        {locale === "hi" ? "रिकवरी योजना अपडेट करें" : "Update recovery plan"}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-[var(--text)]">
                          {locale === "hi" ? "रिकवरी योजना अपडेट करें" : "Update recovery plan"}
                        </p>
                        {replanning && (
                          <span className="text-xs text-[var(--primary)]">
                            {locale === "hi" ? "अपडेट हो रहा है..." : "Updating..."}
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        disabled={replanning}
                        value={replanFeedback}
                        onChange={(e) => setReplanFeedback(e.target.value)}
                        placeholder={
                          locale === "hi"
                            ? "बताएं कि क्या काम नहीं आया या क्या बदल गया (वैकल्पिक, अधिकतम 2000 अक्षर)..."
                            : "Share what didn't work or what changed (optional, max 2000 chars)..."
                        }
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-secondary)]"
                      />
                      {replanError && (
                        <p className="text-xs text-[var(--error)]">{replanError}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={replanning}
                          onClick={handleReplanSubmit}
                          className="rounded-full bg-[var(--primary)] px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                        >
                          {replanError
                            ? locale === "hi"
                              ? "पुनः प्रयास करें"
                              : "Retry"
                            : locale === "hi"
                              ? "योजना अपडेट करें"
                              : "Update recovery plan"}
                        </button>
                        <button
                          type="button"
                          disabled={replanning}
                          onClick={() => {
                            setShowReplanPanel(false);
                            setReplanError(null);
                          }}
                          className="rounded-full border border-[var(--border)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text)]"
                        >
                          {locale === "hi" ? "रद्द करें" : "Cancel"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Right Column: Context & Follow-up Composer */}
            <motion.aside
              initial={reducedMotion ? false : softFadeUp.initial}
              animate={softFadeUp.animate}
              transition={{ duration: 0.45, delay: 0.15, ease: PETERIK_EASE }}
              className="lg:col-span-5"
            >
              <div className="space-y-4 border-t border-[var(--border)] pt-6 lg:border-t-0 lg:pt-0">
                <div className="flex items-center gap-3">
                  <Spark3D
                    state={followUpLoading ? "understanding" : "welcome"}
                    size="clamp(72px, 10vw, 104px)"
                    interactive={false}
                  />
                  <div>
                    <h3 className="font-[family-name:var(--font-serif)] text-2xl text-[var(--text)]">
                      Follow-up <span className="italic">assistance</span>
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Ask a clarifying question about any step above.
                    </p>
                  </div>
                </div>

                <div
                  className="rounded-2xl p-[1.5px]"
                  style={{
                    background:
                      "linear-gradient(120deg, var(--primary), var(--accent-gold), var(--primary))",
                  }}
                >
                  <div className="rounded-[14.5px] bg-[var(--surface)]">
                    <VoiceComposer
                      value={followUp}
                      onChange={(val) => {
                        setFollowUp(val);
                        if (followUpError) setFollowUpError(null);
                      }}
                      onSubmit={() => {
                        if (!followUpLoading) void handleFollowUpSubmit();
                      }}
                      placeholder={
                        locale === "hi"
                          ? "क्या आपको और मदद चाहिए?"
                          : "Still need help?"
                      }
                      disabled={followUpLoading}
                    />
                  </div>
                </div>

                {followUpLoading && (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="text-xs text-[var(--text-secondary)] underline underline-offset-4"
                  >
                    Cancel request
                  </button>
                )}

                {followUpError && (
                  <div role="alert" className="flex items-center gap-3 text-xs text-[var(--error)]">
                    <span>{followUpError}</span>
                    <button
                      type="button"
                      onClick={() => void handleFollowUpSubmit()}
                      className="underline underline-offset-4"
                    >
                      Retry
                    </button>
                  </div>
                )}

                <ConversationTurnList turns={conversationTurns} />
                {followUpAnswer && (
                  <ResponseReveal>
                    <div className="space-y-3 border-t border-[var(--border)] pt-4 text-sm leading-relaxed text-[var(--text)]">
                      <p>{followUpAnswer}</p>
                      {followUpSources.length > 0 && (
                        <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                          {followUpSources.map((src, idx) => (
                            <li key={src.url ?? idx}>
                              {src.url && /^https?:\/\//i.test(src.url) ? (
                                <a
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline underline-offset-2 hover:text-[var(--primary)]"
                                >
                                  {src.title || src.url}
                                </a>
                              ) : (
                                <span>{src.title}</span>
                              )}
                              {(src.snippet || src.excerpt) && (
                                <p className="mt-0.5 opacity-80">
                                  {src.snippet || src.excerpt}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                      <VoicePlayback text={followUpAnswer} />
                    </div>
                  </ResponseReveal>
                )}

                {(showResolutionConfirm || plan.status === "resolved") && (
                  <RecoveryFeedback
                    initialMood={mood}
                    submitting={feedbackSubmitting}
                    error={feedbackError}
                    onSubmitFeedback={async (payload: SituationResolveRequest) => {
                      const resolvePayload: SituationResolveRequest = {
                        ...payload,
                        confirmed: true,
                        continue_recovery: false,
                      };
                      if (plan.isDevFixture || !isCanonicalUuid(plan.id)) {
                        const nextStatus =
                          resolvePayload.resolution_outcome === "resolved"
                            ? "resolved"
                            : "active";
                        setPlan((prev) =>
                          prev ? { ...prev, status: nextStatus } : prev
                        );
                        if (nextStatus === "active") {
                          setShowResolutionConfirm(false);
                        }
                        return;
                      }
                      setFeedbackSubmitting(true);
                      setFeedbackError(null);
                      try {
                        const updated = await resolveSituation(plan.id, resolvePayload);
                        const nextStatus =
                          updated.status === "resolved" ? "resolved" : "active";
                        setPlan((prev) => {
                          if (!prev) return prev;
                          const next = { ...prev, status: nextStatus as "active" | "resolved" };
                          try {
                            sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
                          } catch {
                            // sessionStorage unavailable
                          }
                          return next;
                        });
                        if (nextStatus === "active") {
                          setShowResolutionConfirm(false);
                        }
                      } catch {
                        setFeedbackError(
                          locale === "hi"
                            ? "प्रतिक्रिया सहेजी नहीं जा सकी। कृपया पुनः प्रयास करें।"
                            : "Could not save your feedback. Please try again."
                        );
                      } finally {
                        setFeedbackSubmitting(false);
                      }
                    }}
                    onContinueRecovery={async () => {
                      if (plan.isDevFixture || !isCanonicalUuid(plan.id)) {
                        setPlan((prev) =>
                          prev ? { ...prev, status: "active" } : prev
                        );
                        setShowResolutionConfirm(false);
                        return;
                      }
                      setFeedbackSubmitting(true);
                      setFeedbackError(null);
                      try {
                        const updated = await resolveSituation(plan.id, {
                          confirmed: false,
                          continue_recovery: true,
                        });
                        const nextStatus =
                          updated.status === "resolved" ? "resolved" : "active";
                        setPlan((prev) => {
                          if (!prev) return prev;
                          const next = { ...prev, status: nextStatus as "active" | "resolved" };
                          try {
                            sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
                          } catch {
                            // sessionStorage unavailable
                          }
                          return next;
                        });
                        setShowResolutionConfirm(false);
                      } catch {
                        setFeedbackError(
                          locale === "hi"
                            ? "रिकवरी जारी नहीं रखी जा सकी। कृपया पुनः प्रयास करें।"
                            : "Could not continue recovery. Please try again."
                        );
                      } finally {
                        setFeedbackSubmitting(false);
                      }
                    }}
                    onSkip={() => router.push("/dashboard")}
                  />
                )}

                <SparkCheckIn
                  heading={
                    locale === "hi"
                      ? "अब आप कैसा महसूस कर रहे हैं?"
                      : "How are you feeling now?"
                  }
                  supportingText={
                    locale === "hi"
                      ? "अगर अभी भी मुश्किल लग रहा है तो कोई बात नहीं।"
                      : "It's okay if things still feel difficult."
                  }
                  selected={mood}
                  onSelect={async (next) => {
                    setMood(next);
                    saveMood(next, plan?.id);
                    if (plan?.id && !plan.isDevFixture && isCanonicalUuid(plan.id)) {
                      try {
                        await fetch(`/api/proxy/situations/${plan.id}/check-ins`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ mood: next }),
                        });
                      } catch {
                        // preserve access to recovery plan
                      }
                    }
                  }}
                />
              </div>
            </motion.aside>
          </div>
        )}
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
        RECLAIM — CodeSolstice NSUT
      </footer>
    </div>
  );
}
