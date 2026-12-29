"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { AnalysisPixelMatrix } from "@/components/AnalysisPixelMatrix";
import { SparkAvatar } from "@/components/spark/SparkAvatar";
import { SparkCheckIn } from "@/components/spark/SparkCheckIn";
import { useTheme } from "@/components/ThemeProvider";
import {
  getSupportiveAcknowledgment,
  loadSavedMood,
  saveMood,
} from "@/lib/emotionalSupport";
import type { SparkActivity, SparkMood } from "@/lib/sparkMotion";
import { blurToFocus, PETERIK_EASE, softFadeUp } from "@/lib/motion";
import {
  DEV_LAPTOP_CRASH_FIXTURE,
  sendFollowUpQuestion,
  type RecoveryPlanResponse,
} from "@/lib/recoveryApi";

const PLAN_STORAGE_KEY = "reclaim_active_plan";

export default function RecoveryPage() {
  const { theme, toggleTheme } = useTheme();
  const reducedMotion = useReducedMotion();
  const abortRef = useRef<AbortController | null>(null);

  const [plan, setPlan] = useState<RecoveryPlanResponse | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [followUp, setFollowUp] = useState("");
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [followUpAnswer, setFollowUpAnswer] = useState<string | null>(null);
  const [mood, setMood] = useState<SparkMood | null>(null);
  const [viewFullPlan, setViewFullPlan] = useState(false);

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

  const toggleAction = (id: string) => {
    if (!plan) return;
    const next: RecoveryPlanResponse = {
      ...plan,
      actions: plan.actions.map((a) =>
        a.id === id ? { ...a, completed: !a.completed } : a
      ),
    };
    setPlan(next);
    try {
      sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // sessionStorage unavailable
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
      const res = await sendFollowUpQuestion(
        plan.id,
        trimmed,
        controller.signal
      );
      setFollowUpAnswer(res.answer);
      setFollowUp("");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setFollowUpError(
        "Could not reach the follow-up service. Your question is preserved."
      );
    } finally {
      setFollowUpLoading(false);
    }
  };

  const handleMarkResolved = () => {
    if (!plan) return;
    const next: RecoveryPlanResponse = { ...plan, status: "resolved" };
    setPlan(next);
    try {
      sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // sessionStorage unavailable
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

  const followUpActivity: SparkActivity = followUpLoading
    ? "thinking"
    : followUpError
      ? "unavailable"
      : followUpAnswer
        ? "supporting"
        : followUp.trim().length > 0
          ? "listening"
          : "idle";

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
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)]"
          >
            New situation
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)]"
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>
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
                  <SparkAvatar
                    mood={mood ?? "neutral"}
                    activity={allCompleted ? "celebrating" : "supporting"}
                    size={48}
                  />
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {getSupportiveAcknowledgment(mood, plan.title)}
                  </p>
                </div>
                {plan.summary && (
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {plan.summary}
                  </p>
                )}
                {isDistressed && !allCompleted && (
                  <button
                    type="button"
                    onClick={() => setViewFullPlan((prev) => !prev)}
                    className="mt-3 text-xs font-medium text-[var(--primary)] underline underline-offset-4"
                  >
                    {viewFullPlan ? "Show one step at a time" : "View full plan"}
                  </button>
                )}

                {/* Completion Progress Bar */}
                <div className="mt-5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span>
                      {completedCount} of {totalCount} actions completed
                    </span>
                    <span>{progressPct}%</span>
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
                        Mark as resolved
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
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold transition-colors ${
                              action.completed
                                ? "border-[var(--success)] bg-[var(--success)] text-white"
                                : "border-[var(--border)] bg-transparent text-transparent"
                            }`}
                            aria-hidden="true"
                          >
                            ✓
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
                  <SparkAvatar
                    mood={mood ?? "neutral"}
                    activity={followUpActivity}
                    size={44}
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
                  <div className="flex items-end gap-3 rounded-[14.5px] bg-[var(--surface)] p-3.5">
                    <textarea
                      rows={2}
                      value={followUp}
                      onChange={(e) => {
                        setFollowUp(e.target.value);
                        if (followUpError) setFollowUpError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          if (!followUpLoading) void handleFollowUpSubmit();
                        }
                      }}
                      placeholder="Still need help?"
                      aria-label="Still need help?"
                      disabled={followUpLoading}
                      className="min-h-[48px] w-full resize-none bg-transparent text-sm text-[var(--text)] placeholder:font-[family-name:var(--font-serif)] placeholder:text-base placeholder:italic placeholder:text-[var(--text-secondary)] focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => void handleFollowUpSubmit()}
                      disabled={followUpLoading || followUp.trim().length === 0}
                      aria-label="Send follow-up question"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-white disabled:opacity-40"
                    >
                      {followUpLoading ? (
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      ) : (
                        <span aria-hidden="true">→</span>
                      )}
                    </button>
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

                {followUpAnswer && (
                  <div className="border-t border-[var(--border)] pt-4 text-sm leading-relaxed text-[var(--text)]">
                    {followUpAnswer}
                  </div>
                )}

                <SparkCheckIn
                  heading="How are you feeling now?"
                  supportingText="It's okay if things still feel difficult."
                  selected={mood}
                  onSelect={(next) => {
                    setMood(next);
                    saveMood(next);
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
