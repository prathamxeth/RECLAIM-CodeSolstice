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
import { resolveSituation } from "@/services/situations";
import type { ActionSourceRead, SituationResolveRequest } from "@/types/api";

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
    if (!plan) return;
    const target = plan.actions.find((a) => a.id === id);
    if (!target) return;
    const nextCompleted = !target.completed;
    const prevPlan = plan;
    const next: RecoveryPlanResponse = {
      ...plan,
      actions: plan.actions.map((a) =>
        a.id === id ? { ...a, completed: nextCompleted } : a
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

    try {
      const res = await fetch(`/api/proxy/actions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextCompleted ? "completed" : "pending" }),
      });
      if (!res.ok) {
        setPlan(prevPlan);
        return;
      }
      if (nextCompleted) {
        setSparkActionId(id);
        setTimeout(() => setSparkActionId(null), 550);
      }
    } catch {
      setPlan(prevPlan);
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
      if (status === 401) {
        setFollowUpError(
          locale === "hi"
            ? "आपका सत्र समाप्त हो गया है। कृपया पुनः साइन इन करें।"
            : "Your session has expired. Please sign in again."
        );
      } else {
        setFollowUpError(
          locale === "hi"
            ? "फ़ॉलो-अप सेवा से संपर्क नहीं हो सका। आपका प्रश्न सुरक्षित है।"
            : "Could not reach the follow-up service. Your question is preserved."
        );
      }
    } finally {
      setFollowUpLoading(false);
    }
  };

  const handleMarkResolved = async () => {
    if (!plan) return;
    if (plan.isDevFixture) {
      const next: RecoveryPlanResponse = { ...plan, status: "resolved" };
      setPlan(next);
      try {
        sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // sessionStorage unavailable
      }
      return;
    }
    if (!isCanonicalUuid(plan.id)) return;
    try {
      const res = await fetch(`/api/proxy/situations/${plan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "resolved" }),
      });
      if (!res.ok) return;
      const next: RecoveryPlanResponse = { ...plan, status: "resolved" };
      setPlan(next);
      try {
        sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // sessionStorage unavailable
      }
    } catch {
      // preserve current state on failure
    }
  };

  const completedCount = plan
    ? plan.actions.filter((a) => a.completed).length
    : 0;
  const totalCount = plan ? plan.actions.length : 0;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const allCompleted = totalCount > 0 && completedCount === totalCount;

  const isDistressed = mood === "anxious" || mood === "overwhelmed";
  const visibleActions =
    plan && isDistressed && !viewFullPlan
      ? plan.actions.filter((a) => !a.completed).slice(0, 1)
      : plan?.actions ?? [];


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
                  const nextAction = plan ? selectNextAction(plan.actions) : null;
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

                {plan.status === "resolved" && (
                  <RecoveryFeedback
                    initialMood={mood}
                    submitting={feedbackSubmitting}
                    error={feedbackError}
                    onSubmitFeedback={async (payload: SituationResolveRequest) => {
                      if (plan.isDevFixture || !isCanonicalUuid(plan.id)) {
                        const nextStatus =
                          payload.resolution_outcome === "resolved"
                            ? "resolved"
                            : "active";
                        setPlan((prev) =>
                          prev ? { ...prev, status: nextStatus } : prev
                        );
                        return;
                      }
                      setFeedbackSubmitting(true);
                      setFeedbackError(null);
                      try {
                        const updated = await resolveSituation(plan.id, payload);
                        const nextStatus =
                          updated.status === "resolved" ? "resolved" : "active";
                        setPlan((prev) =>
                          prev ? { ...prev, status: nextStatus } : prev
                        );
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
                    onContinueRecovery={() =>
                      setPlan((prev) =>
                        prev ? { ...prev, status: "active" } : prev
                      )
                    }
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
