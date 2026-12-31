"use client";

import { useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { SparkMoodPicker } from "@/components/spark/SparkMoodPicker";
import FadeContent from "@/components/FadeContent";
import type { SparkMood } from "@/lib/sparkMotion";
import type { ResolutionOutcome, SituationResolveRequest } from "@/types/api";

interface RecoveryFeedbackProps {
  initialMood: SparkMood | null;
  onContinueRecovery: () => void;
  onSkip: () => void;
  onSubmitFeedback?: (payload: SituationResolveRequest) => Promise<void> | void;
  submitting?: boolean;
  error?: string | null;
}

export function RecoveryFeedback({
  initialMood,
  onContinueRecovery,
  onSkip,
  onSubmitFeedback,
  submitting = false,
  error = null,
}: RecoveryFeedbackProps) {
  const { locale } = useLocale();
  const [outcome, setOutcome] = useState<ResolutionOutcome>("resolved");
  const [mood, setMood] = useState<SparkMood | null>(initialMood);
  const [rating, setRating] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleFinish = async () => {
    if (submitting) return;
    if (onSubmitFeedback) {
      await onSubmitFeedback({
        resolution_outcome: outcome,
        helpfulness_rating: rating,
        resolution_mood: mood,
        resolution_feedback: notes.trim() ? notes.trim() : null,
        skip_feedback: false,
      });
    }
    setSubmitted(true);
  };

  return (
    <FadeContent blur duration={0.35} trigger="mount">
      <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6">
      <h2 className="font-[family-name:var(--font-serif)] text-2xl text-[var(--text)]">
        {locale === "hi"
          ? "अब आप कैसा महसूस कर रहे हैं?"
          : "How are you feeling now?"}
      </h2>

      <div className="space-y-2">
        <p className="text-xs font-medium text-[var(--text-secondary)]">
          {locale === "hi"
            ? "स्थिति की वर्तमान अवस्था"
            : "How did this turn out?"}
        </p>
        <div className="flex flex-wrap gap-2">
          {(
            [
              {
                value: "resolved" as const,
                en: "Resolved",
                hi: "हल हो गया",
              },
              {
                value: "partially_resolved" as const,
                en: "Partially resolved",
                hi: "आंशिक रूप से हल",
              },
              {
                value: "unresolved" as const,
                en: "Still unresolved",
                hi: "अभी भी अनसुलझा",
              },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={submitting}
              onClick={() => setOutcome(option.value)}
              aria-pressed={outcome === option.value}
              className={`min-h-[44px] rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                outcome === option.value
                  ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                  : "border-[var(--border)] text-[var(--text)]"
              }`}
            >
              {locale === "hi" ? option.hi : option.en}
            </button>
          ))}
        </div>
      </div>

      <SparkMoodPicker selected={mood} onSelect={setMood} />

      <div className="space-y-2">
        <p className="text-xs font-medium text-[var(--text-secondary)]">
          {locale === "hi"
            ? "यह बातचीत कितनी मददगार रही? (1–5)"
            : "How helpful was this recovery conversation? (1–5)"}
        </p>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              aria-pressed={rating === n}
              className={`min-h-[44px] min-w-[44px] rounded-lg border text-sm font-medium transition-colors ${
                rating === n
                  ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                  : "border-[var(--border)] text-[var(--text)]"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          {locale === "hi"
            ? "हम क्या बेहतर कर सकते थे? (वैकल्पिक)"
            : "What could we have done better? (optional)"}
        </label>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full resize-none rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm text-[var(--text)] focus:border-[var(--primary)] focus:outline-none"
        />
      </div>

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}

      {submitted && !error && (
        <p className="text-xs text-[var(--text-secondary)]" role="status">
          {locale === "hi"
            ? "आपकी प्रतिक्रिया दर्ज कर ली गई है।"
            : "Feedback recorded for this session."}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={submitting}
          onClick={() => {
            void handleFinish();
          }}
          className="min-h-[44px] rounded-full bg-[var(--primary)] px-5 py-2 text-xs font-medium text-white disabled:opacity-50"
        >
          {submitting
            ? locale === "hi"
              ? "सहेजा जा रहा है..."
              : "Saving..."
            : locale === "hi"
              ? "समाप्त करें"
              : "Finish"}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={onContinueRecovery}
          className="min-h-[44px] rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text)] disabled:opacity-50"
        >
          {locale === "hi" ? "मदद जारी रखें" : "Continue recovery"}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={onSkip}
          className="min-h-[44px] px-3 py-2 text-xs text-[var(--text-secondary)] underline underline-offset-4 disabled:opacity-50"
        >
          {locale === "hi" ? "छोड़ें" : "Skip feedback"}
        </button>
      </div>
      </section>
    </FadeContent>
  );
}
