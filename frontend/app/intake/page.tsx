"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { useTheme } from "@/components/ThemeProvider";
import { blurToFocus, PETERIK_EASE, softFadeUp } from "@/lib/motion";

const EXAMPLE_SITUATIONS = [
  "I lost my phone.",
  "My laptop crashed.",
  "I missed my train.",
] as const;

const DRAFT_STORAGE_KEY = "reclaim_intake_draft";
const META_STORAGE_KEY = "reclaim_intake_meta";

const CATEGORY_OPTIONS = [
  { id: "tech", label: "Tech / Device" },
  { id: "academic", label: "Academic" },
  { id: "work", label: "Work / Career" },
  { id: "travel", label: "Travel / Transit" },
  { id: "personal", label: "Personal" },
] as const;

const URGENCY_OPTIONS = [
  { id: "high", label: "Urgent (Today)" },
  { id: "medium", label: "Moderate (This week)" },
  { id: "low", label: "Low (Flexible)" },
] as const;

export default function IntakePage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const reducedMotion = useReducedMotion();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [situation, setSituation] = useState("");
  const [category, setCategory] = useState<string>("");
  const [urgency, setUrgency] = useState<string>("");
  const [focused, setFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedNote, setSubmittedNote] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = sessionStorage.getItem(DRAFT_STORAGE_KEY);
        if (saved) setSituation(saved);
        const savedMeta = sessionStorage.getItem(META_STORAGE_KEY);
        if (savedMeta) {
          const parsed = JSON.parse(savedMeta) as {
            category?: string;
            urgency?: string;
          };
          if (parsed.category) setCategory(parsed.category);
          if (parsed.urgency) setUrgency(parsed.urgency);
        }
      } catch {
        // sessionStorage unavailable
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const persistMeta = (nextCategory: string, nextUrgency: string) => {
    try {
      sessionStorage.setItem(
        META_STORAGE_KEY,
        JSON.stringify({ category: nextCategory, urgency: nextUrgency })
      );
    } catch {
      // sessionStorage unavailable
    }
  };

  const handleSelectExample = (text: string) => {
    setSituation(text);
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, text);
    } catch {
      // sessionStorage unavailable
    }
    setError(null);
    setSubmittedNote(null);
    textareaRef.current?.focus();
  };

  const submitSituation = () => {
    const trimmed = situation.trim();
    if (!trimmed) {
      setError("Please describe what happened before continuing.");
      return;
    }
    if (!category || !urgency) {
      setError("Please select both a category and urgency level before continuing.");
      return;
    }
    persistMeta(category, urgency);
    setSubmitting(true);
    setError(null);
    router.push("/analysis");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!submitting) {
        void submitSituation();
      }
    }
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
            aria-label="Onboarding step 2 of 3"
          >
            <span className="h-1.5 w-2 rounded-full bg-[var(--primary)]" />
            <span className="h-1.5 w-5 rounded-full bg-[var(--primary)]" />
            <span className="h-1.5 w-2 rounded-full bg-[var(--border)]" />
          </div>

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

      {/* Main Intake Composition */}
      <main className="mx-auto my-auto flex w-full max-w-2xl flex-col items-start py-10 sm:py-14">
        <motion.h1
          initial={reducedMotion ? false : blurToFocus.initial}
          animate={blurToFocus.animate}
          transition={{ duration: 0.45, ease: PETERIK_EASE }}
          className="font-[family-name:var(--font-serif)] text-4xl leading-[1.08] tracking-tight text-[var(--text)] sm:text-5xl"
        >
          What went <span className="italic">wrong?</span>
        </motion.h1>

        <motion.p
          initial={reducedMotion ? false : softFadeUp.initial}
          animate={softFadeUp.animate}
          transition={{ duration: 0.4, delay: reducedMotion ? 0 : 0.1, ease: PETERIK_EASE }}
          className="mt-3 text-base text-[var(--text-secondary)] sm:text-lg"
        >
          Tell us what happened. Let&apos;s figure out your next step.
        </motion.p>

        {/* Central Composer with Animated Cobalt & Gold Gradient Border */}
        <motion.div
          initial={reducedMotion ? false : softFadeUp.initial}
          animate={softFadeUp.animate}
          transition={{ duration: 0.45, delay: reducedMotion ? 0 : 0.18, ease: PETERIK_EASE }}
          className="mt-8 w-full"
        >
          <div
            className={`rounded-2xl p-[1.5px] transition-opacity duration-200 ${
              focused ? "opacity-100" : "opacity-85"
            }`}
            style={{
              background:
                "linear-gradient(120deg, var(--primary), var(--accent-gold), var(--primary))",
            }}
          >
            <div className="flex items-end gap-3 rounded-[14.5px] bg-[var(--surface)] p-3.5 sm:p-4">
              <textarea
                ref={textareaRef}
                rows={2}
                value={situation}
                onChange={(e) => {
                  const val = e.target.value;
                  setSituation(val);
                  try {
                    sessionStorage.setItem(DRAFT_STORAGE_KEY, val);
                  } catch {
                    // sessionStorage unavailable
                  }
                  if (error) setError(null);
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onKeyDown={handleKeyDown}
                placeholder="Describe your situation..."
                aria-label="Describe your situation"
                disabled={submitting}
                className="max-h-[220px] min-h-[52px] w-full resize-none bg-transparent text-base text-[var(--text)] placeholder:font-[family-name:var(--font-serif)] placeholder:text-lg placeholder:italic placeholder:text-[var(--text-secondary)] focus:outline-none disabled:opacity-60"
              />

              <button
                type="button"
                onClick={() => void submitSituation()}
                disabled={submitting || situation.trim().length === 0}
                aria-label={submitting ? "Submitting situation" : "Submit situation"}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-white transition-transform duration-150 hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
              >
                {submitting ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <span aria-hidden="true" className="text-lg leading-none">
                    →
                  </span>
                )}
              </button>
            </div>
          </div>
        </motion.div>

        {/* Category & Urgency Selectors */}
        <motion.div
          initial={reducedMotion ? false : softFadeUp.initial}
          animate={softFadeUp.animate}
          transition={{ duration: 0.45, delay: reducedMotion ? 0 : 0.22, ease: PETERIK_EASE }}
          className="mt-5 flex w-full flex-col gap-3"
        >
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Situation category">
            {CATEGORY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setCategory(opt.id);
                  persistMeta(opt.id, urgency);
                  if (error) setError(null);
                }}
                aria-pressed={category === opt.id}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  category === opt.id
                    ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--primary)] hover:text-[var(--text)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Urgency level">
            {URGENCY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setUrgency(opt.id);
                  persistMeta(category, opt.id);
                  if (error) setError(null);
                }}
                aria-pressed={urgency === opt.id}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  urgency === opt.id
                    ? "border-[var(--accent-gold)] bg-[var(--surface)] text-[var(--text)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--primary)] hover:text-[var(--text)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </motion.div>

        {/* Three Selectable Example Situations */}
        <motion.div
          initial={reducedMotion ? false : softFadeUp.initial}
          animate={softFadeUp.animate}
          transition={{ duration: 0.45, delay: reducedMotion ? 0 : 0.26, ease: PETERIK_EASE }}
          className="mt-5 flex flex-wrap gap-2.5"
        >
          {EXAMPLE_SITUATIONS.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => handleSelectExample(example)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--primary)] hover:text-[var(--text)] sm:text-sm"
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
              onClick={() => void submitSituation()}
              className="underline underline-offset-4"
            >
              Retry
            </button>
          </div>
        )}

        {submittedNote && (
          <p
            role="status"
            className="mt-5 text-sm text-[var(--success)]"
          >
            {submittedNote}
          </p>
        )}
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
        RECLAIM — CodeSolstice NSUT
      </footer>
    </div>
  );
}
