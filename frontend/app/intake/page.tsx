"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { useTheme } from "@/components/ThemeProvider";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";
import { VoiceComposer } from "@/components/voice/VoiceComposer";
import { EditorialReveal } from "@/components/motion/EditorialReveal";
import { SparkCheckIn } from "@/components/spark/SparkCheckIn";
import { loadSavedMood, saveMood } from "@/lib/emotionalSupport";
import { PETERIK_EASE, softFadeUp } from "@/lib/motion";
import type { SparkMood } from "@/lib/sparkMotion";

const DRAFT_STORAGE_KEY = "reclaim_intake_draft";

export default function IntakePage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { locale, messages } = useLocale();
  const reducedMotion = useReducedMotion();

  const [situation, setSituation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mood, setMood] = useState<SparkMood | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMood(loadSavedMood());
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = sessionStorage.getItem(DRAFT_STORAGE_KEY);
        if (saved) setSituation(saved);
      } catch {
        // sessionStorage unavailable
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const exampleSituations = [
    messages.intake.examples.phone,
    messages.intake.examples.laptop,
    messages.intake.examples.train,
  ];

  const handleSituationChange = (val: string) => {
    setSituation(val);
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, val);
    } catch {
      // sessionStorage unavailable
    }
    if (error) setError(null);
  };

  const handleSelectExample = (text: string) => {
    handleSituationChange(text);
  };

  const submitSituation = (overrideText?: string) => {
    const trimmed = (overrideText ?? situation).trim();
    if (!trimmed) {
      setError(
        locale === "hi"
          ? "आगे बढ़ने से पहले कृपया बताएं कि क्या हुआ।"
          : "Please describe what happened before continuing."
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    router.push("/analysis");
  };

  return (
    <div className="flex min-h-dvh flex-col justify-between px-6 py-6 sm:px-10 sm:py-8 lg:px-16 lg:py-10">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <Link
          href="/"
          aria-label={messages.common.backToWelcome}
          className="inline-flex min-h-[44px] items-center"
        >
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
          <div
            className="hidden items-center gap-1.5 sm:flex"
            aria-label="Onboarding step 2 of 3"
          >
            <span className="h-1.5 w-2 rounded-full bg-[var(--primary)]" />
            <span className="h-1.5 w-5 rounded-full bg-[var(--primary)]" />
            <span className="h-1.5 w-2 rounded-full bg-[var(--border)]" />
          </div>

          <LanguageSelector />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="min-h-[44px] rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)]"
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>
      </header>

      {/* Main Intake Composition */}
      <main className="mx-auto my-auto flex w-full max-w-2xl flex-col items-start py-10 sm:py-14">
        <EditorialReveal>
          <h1 className="font-[family-name:var(--font-serif)] text-4xl leading-[1.12] tracking-tight text-[var(--text)] sm:text-5xl">
            {messages.intake.headline}
          </h1>
        </EditorialReveal>

        <motion.p
          initial={reducedMotion ? false : softFadeUp.initial}
          animate={softFadeUp.animate}
          transition={{ duration: 0.4, delay: reducedMotion ? 0 : 0.1, ease: PETERIK_EASE }}
          className="mt-3 text-base text-[var(--text-secondary)] sm:text-lg"
        >
          {messages.intake.supporting}
        </motion.p>

        {/* Central Voice + Text Composer with Cobalt & Gold Gradient Border */}
        <motion.div
          initial={reducedMotion ? false : softFadeUp.initial}
          animate={softFadeUp.animate}
          transition={{ duration: 0.45, delay: reducedMotion ? 0 : 0.18, ease: PETERIK_EASE }}
          className="mt-8 w-full"
        >
          <div
            className="rounded-2xl p-[1.5px]"
            style={{
              background:
                "linear-gradient(120deg, var(--primary), var(--accent-gold), var(--primary))",
            }}
          >
            <div className="rounded-[14.5px] bg-[var(--surface)]">
              <VoiceComposer
                value={situation}
                onChange={handleSituationChange}
                onSubmit={(val) => submitSituation(val)}
                placeholder={messages.intake.placeholder}
                disabled={submitting}
              />
            </div>
          </div>
        </motion.div>

        {/* Three Selectable Example Situations */}
        <motion.div
          initial={reducedMotion ? false : softFadeUp.initial}
          animate={softFadeUp.animate}
          transition={{ duration: 0.45, delay: reducedMotion ? 0 : 0.26, ease: PETERIK_EASE }}
          className="mt-5 flex flex-wrap gap-2.5"
        >
          {exampleSituations.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => handleSelectExample(example)}
              className="min-h-[44px] rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--primary)] hover:text-[var(--text)] sm:text-sm"
            >
              {example}
            </button>
          ))}
        </motion.div>

        {/* Validation / Network Error + Retry */}
        {error && (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center gap-3 text-sm text-[var(--error)]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => submitSituation()}
              className="min-h-[44px] underline underline-offset-4"
            >
              {messages.common.retry}
            </button>
          </div>
        )}

        <div className="mt-8 w-full">
          <SparkCheckIn
            heading={
              locale === "hi"
                ? "अभी आप कैसा महसूस कर रहे हैं?"
                : "How are you feeling right now?"
            }
            supportingText={
              locale === "hi"
                ? "सब कुछ समझाने की ज़रूरत नहीं है।"
                : "You don't have to explain everything."
            }
            selected={mood}
            onSelect={(next) => {
              setMood(next);
              saveMood(next);
            }}
          />
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
        RECLAIM — CodeSolstice NSUT
      </footer>
    </div>
  );
}
