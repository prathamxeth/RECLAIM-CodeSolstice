"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";
import { Spark3D } from "@/components/spark/Spark3D";
import { AmbientStrands } from "@/components/motion/AmbientStrands";
import { AccountMenu } from "@/components/AccountMenu";
import { VoiceComposer } from "@/components/voice/VoiceComposer";
import { EditorialReveal } from "@/components/motion/EditorialReveal";
import BlurText from "@/components/BlurText";
import FadeContent from "@/components/FadeContent";
import { PETERIK_EASE, softFadeUp } from "@/lib/motion";

const DRAFT_STORAGE_KEY = "reclaim_intake_draft";

export default function IntakePage() {
  const router = useRouter();
  const { locale, messages } = useLocale();
  const reducedMotion = useReducedMotion();

  const [situation, setSituation] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!submitting) return;
    const timer = setTimeout(() => {
      setSubmitting(false);
    }, 6000);
    return () => clearTimeout(timer);
  }, [submitting]);

  const submitSituation = (overrideText?: string) => {
    if (submitting) return;
    const trimmed = (overrideText ?? situation).trim();
    if (!trimmed) {
      setError(
        locale === "hi"
          ? "आगे बढ़ने से पहले कृपया बताएं कि क्या हुआ।"
          : "Please describe what happened before continuing."
      );
      return;
    }
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, trimmed);
    } catch {
      // sessionStorage unavailable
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
          <AccountMenu />
        </div>
      </header>

      {/* Main Intake Composition */}
      <main className="mx-auto my-auto flex w-full max-w-2xl flex-col items-start py-10 sm:py-14">
        <div className="relative mb-4 flex items-center gap-4">
          <AmbientStrands className="absolute -inset-x-12 -inset-y-6 w-[140%] max-w-none" />
          <Spark3D state={isListening ? "listening" : "intake"} size="clamp(132px, 19vw, 184px)" />
        </div>
        <EditorialReveal>
          <BlurText
            as="h1"
            text={messages.intake.headline}
            delay={40}
            animateBy="words"
            direction="top"
            className="font-[family-name:var(--font-serif)] text-4xl leading-[1.12] tracking-tight text-[var(--text)] sm:text-5xl"
          />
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
        <FadeContent blur duration={0.4} delay={0.12} trigger="mount" className="mt-8 w-full">
          <div
            className="rounded-2xl p-[1.5px] shadow-sm transition-shadow focus-within:shadow-md"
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
                onListeningChange={setIsListening}
                placeholder={messages.intake.placeholder}
                disabled={submitting}
              />
            </div>
          </div>
        </FadeContent>

        {/* Selectable Emotional & Practical Example Pills */}
        <motion.div
          initial={reducedMotion ? false : softFadeUp.initial}
          animate={softFadeUp.animate}
          transition={{ duration: 0.45, delay: reducedMotion ? 0 : 0.26, ease: PETERIK_EASE }}
          className="mt-5 flex flex-wrap gap-2.5"
        >
          {[
            ...exampleSituations,
            ...(locale === "hi"
              ? [
                  "मैं बहुत घबराया हुआ हूँ और ध्यान नहीं लगा पा रहा हूँ।",
                  "मुझे पैनिक अटैक आ रहा है या मैं असुरक्षित महसूस कर रहा हूँ।",
                  "मेरी छात्रवृत्ति या परीक्षा फॉर्म में गलती हो गई है।",
                  "किसी करीबी के साथ मेरा गंभीर विवाद हो गया है।",
                ]
              : [
                  "I'm feeling overwhelmed and can't focus.",
                  "I'm having a panic attack or feeling unsafe.",
                  "My scholarship or exam form has an error.",
                  "I had a conflict with someone close.",
                ]),
          ].map((example) => (
            <div
              key={example}
              className="rounded-full p-[1.5px] transition-transform hover:scale-[1.01]"
              style={{
                background:
                  "linear-gradient(120deg, rgba(41, 84, 209, 0.5), rgba(255, 201, 74, 0.65), rgba(41, 84, 209, 0.5))",
              }}
            >
              <button
                type="button"
                onClick={() => handleSelectExample(example)}
                className="min-h-[42px] rounded-full bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text)] sm:text-sm"
              >
                {example}
              </button>
            </div>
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

      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
        RECLAIM — CodeSolstice NSUT
      </footer>
    </div>
  );
}
