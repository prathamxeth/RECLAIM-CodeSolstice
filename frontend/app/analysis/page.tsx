"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { AnalysisPixelMatrix } from "@/components/AnalysisPixelMatrix";
import { AmbientParticles } from "@/components/motion/AmbientParticles";
import { StatusShimmer } from "@/components/motion/StatusShimmer";
import { StatusTransition } from "@/components/motion/StatusTransition";
import { Spark3D, type Spark3DState } from "@/components/spark/Spark3D";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";
import { AccountMenu } from "@/components/AccountMenu";
import { EditorialReveal } from "@/components/motion/EditorialReveal";
import BlurText from "@/components/BlurText";
import { getAnalysisMoodReassurance, loadSavedMood } from "@/lib/emotionalSupport";
import type { SparkMood } from "@/lib/sparkMotion";
import { PETERIK_EASE, softFadeUp } from "@/lib/motion";
import {
  DEV_LAPTOP_CRASH_FIXTURE,
  type RecoveryPlanResponse,
} from "@/lib/recoveryApi";
import type { PixelMatrixStage } from "@/components/AnalysisPixelMatrix";

const DRAFT_STORAGE_KEY = "reclaim_intake_draft";

const STAGE_LABELS: Record<PixelMatrixStage, string> = {
  understanding: "Understanding your situation",
  retrieving: "Finding relevant information",
  grounding: "Matching evidence",
  planning: "Organizing recovery steps",
  ready: "Recovery plan ready",
  unavailable: "Unable to retrieve guidance",
};

export default function AnalysisPage() {
  const router = useRouter();
  const { locale, messages } = useLocale();
  const localeRef = useRef(locale);
  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);
  const reducedMotion = useReducedMotion();
  const abortRef = useRef<AbortController | null>(null);

  const [stage, setStage] = useState<PixelMatrixStage>("understanding");
  const [mood, setMood] = useState<SparkMood>("neutral");

  useEffect(() => {
    const timer = setTimeout(() => {
      setMood(loadSavedMood() ?? "neutral");
    }, 0);
    return () => clearTimeout(timer);
  }, [router]);

  const spark3DState: Spark3DState =
    stage === "retrieving" || stage === "grounding"
      ? "retrieval"
      : stage === "planning"
        ? "planning"
        : stage === "ready"
          ? "completion"
          : "understanding";
  const [loading, setLoading] = useState(true);
  const [slowConnection, setSlowConnection] = useState(false);

  useEffect(() => {
    if (!loading) {
      const id = requestAnimationFrame(() => setSlowConnection(false));
      return () => cancelAnimationFrame(id);
    }
    const timer = setTimeout(() => setSlowConnection(true), 10000);
    return () => clearTimeout(timer);
  }, [loading]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecoveryPlanResponse | null>(null);

  const runAnalysis = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    setResult(null);
    setStage("understanding");

    let description = "";
    try {
      description = sessionStorage.getItem(DRAFT_STORAGE_KEY) || "";
    } catch {
      // sessionStorage unavailable
    }

    if (!description.trim()) {
      setLoading(false);
      setError("No situation description found. Please describe what happened.");
      return;
    }

    let idempotencyKey = "";
    try {
      idempotencyKey = sessionStorage.getItem("reclaim_analysis_idempotency_key") || "";
      if (!idempotencyKey) {
        idempotencyKey = crypto.randomUUID();
        sessionStorage.setItem("reclaim_analysis_idempotency_key", idempotencyKey);
      }
    } catch {
      idempotencyKey = crypto.randomUUID();
    }

    try {
      const res = await fetch("/api/ai/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ situation: description, idempotency_key: idempotencyKey }),
        signal: controller.signal,
      });
      if (res.status === 401) {
        setError(
          localeRef.current === "hi"
            ? "आपका सत्र समाप्त हो गया है। जारी रखने के लिए कृपया साइन इन करें।"
            : "Please sign in to continue your recovery analysis."
        );
        router.replace("/login?next=/analysis");
        return;
      }
      if (!res.ok || !res.body) {
        throw new Error(`Stream unavailable (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const block of lines) {
          const line = block.trim();
          if (!line.startsWith("data:")) continue;
          const event = JSON.parse(line.slice(5).trim()) as {
            stage: PixelMatrixStage;
            plan?: RecoveryPlanResponse;
            message?: string;
          };
          setStage(event.stage);
          if (event.stage === "ready" && event.plan) {
            setResult(event.plan);
            try {
              sessionStorage.setItem(
                "reclaim_active_plan",
                JSON.stringify(event.plan)
              );
            } catch {
              // sessionStorage unavailable
            }
            router.replace("/recovery");
          } else if (event.stage === "unavailable") {
            setError(event.message || "AI service unavailable.");
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(
        "Unable to reach the recovery analysis service. Your input is preserved."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void runAnalysis();
    }, 0);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [runAnalysis]);

  const handleCancel = () => {
    abortRef.current?.abort();
    router.push("/intake");
  };

  const handleUseDevFixture = () => {
    if (process.env.NODE_ENV !== "development") return;
    setError(null);
    setLoading(false);
    setStage("ready");
    setResult(DEV_LAPTOP_CRASH_FIXTURE);
  };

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

        <div className="flex items-center gap-4">
          <div
            className="flex items-center gap-1.5"
            aria-label="Onboarding step 3 of 3"
          >
            <span className="h-1.5 w-2 rounded-full bg-[var(--primary)]" />
            <span className="h-1.5 w-2 rounded-full bg-[var(--primary)]" />
            <span className="h-1.5 w-5 rounded-full bg-[var(--primary)]" />
          </div>

          <LanguageSelector />
          <AccountMenu />
        </div>
      </header>

      {/* Main Analysis Content */}
      <main className="mx-auto my-auto flex w-full max-w-2xl flex-col items-start py-10 sm:py-14">
        <EditorialReveal>
          <BlurText
            as="h1"
            text={messages.analysis.headline}
            delay={40}
            animateBy="words"
            direction="top"
            className="font-[family-name:var(--font-serif)] text-4xl leading-[1.12] tracking-tight text-[var(--text)] sm:text-5xl"
          />
        </EditorialReveal>

        <motion.p
          initial={reducedMotion ? false : softFadeUp.initial}
          animate={softFadeUp.animate}
          transition={{
            duration: 0.4,
            delay: reducedMotion ? 0 : 0.1,
            ease: PETERIK_EASE,
          }}
          className="mt-3 text-base text-[var(--text-secondary)] sm:text-lg"
        >
          {getAnalysisMoodReassurance(mood, locale)}
        </motion.p>
        {slowConnection && loading && (
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            {locale === "hi"
              ? "इसमें सामान्य से थोड़ा ज़्यादा समय लग रहा है।"
              : "This is taking a little longer than usual."}
          </p>
        )}

        {/* Animated Pixel-Cross Matrix + Spark + Ambient Particles */}
        <div className="relative my-8 flex flex-col items-center gap-4 sm:my-10">
          <AmbientParticles
            stage={stage}
            className="pointer-events-none absolute -inset-6 h-40 w-72"
          />
          <div className="relative z-10 flex items-center gap-6">
            <AnalysisPixelMatrix stage={stage} isIndeterminate={loading} />
            <Spark3D state={spark3DState} size="clamp(160px, 22vw, 300px)" />
          </div>
          <div className="relative z-10 text-sm font-medium text-[var(--text-primary)]">
            <StatusShimmer active={stage !== "ready" && stage !== "unavailable"}>
              <StatusTransition stage={stage} />
            </StatusShimmer>
          </div>
        </div>

        {/* Segmented Progress Indicator */}
        <div className="flex w-full max-w-md items-center gap-2" aria-hidden="true">
          {(["understanding", "retrieving", "grounding", "planning", "ready"] as const).map(
            (s) => {
              const isCurrent = s === stage;
              const isReady = stage === "ready";
              return (
                <span
                  key={s}
                  className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                    isReady
                      ? "bg-[var(--success)]"
                      : isCurrent
                        ? "bg-[var(--primary)]"
                        : "bg-[var(--border)]"
                  }`}
                />
              );
            }
          )}
        </div>

        <p role="status" className="mt-4 text-sm font-medium text-[var(--text)]">
          {STAGE_LABELS[stage]}
        </p>

        {/* Functional States */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {loading && (
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)] sm:text-sm"
            >
              {messages.common.cancel}
            </button>
          )}

          {error && (
            <div role="alert" className="flex flex-col items-start gap-3">
              <p className="text-sm text-[var(--error)]">{error}</p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void runAnalysis()}
                  className="rounded-full bg-[var(--primary)] px-5 py-2 text-xs font-medium text-white sm:text-sm"
                >
                  {messages.common.retry}
                </button>
                <Link
                  href="/intake"
                  className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text)] sm:text-sm"
                >
                  {messages.analysis.backToIntake}
                </Link>
                {process.env.NODE_ENV === "development" && (
                  <button
                    type="button"
                    onClick={handleUseDevFixture}
                    className="text-xs text-[var(--accent-gold)] underline underline-offset-4"
                  >
                    Use dev-only fixture
                  </button>
                )}
              </div>
            </div>
          )}

          {result && (
            <div className="flex flex-col items-start gap-3">
              {result.isDevFixture && (
                <p className="text-xs font-medium text-[var(--accent-gold)]">
                  DEV FIXTURE — Not genuine AI output
                </p>
              )}
              <Link
                href="/intake"
                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text)] sm:text-sm"
              >
                Back to situation intake
              </Link>
            </div>
          )}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
        RECLAIM — CodeSolstice NSUT
      </footer>
    </div>
  );
}
