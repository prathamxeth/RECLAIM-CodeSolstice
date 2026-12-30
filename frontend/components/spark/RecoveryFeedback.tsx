"use client";

import { useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { SparkMoodPicker } from "@/components/spark/SparkMoodPicker";
import type { SparkMood } from "@/lib/sparkMotion";

interface RecoveryFeedbackProps {
  initialMood: SparkMood | null;
  onContinueRecovery: () => void;
  onSkip: () => void;
}

export function RecoveryFeedback({
  initialMood,
  onContinueRecovery,
  onSkip,
}: RecoveryFeedbackProps) {
  const { locale } = useLocale();
  const [mood, setMood] = useState<SparkMood | null>(initialMood);
  const [rating, setRating] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [submitted, setSubmitted] = useState(false);

  return (
    <section className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="font-[family-name:var(--font-serif)] text-2xl text-[var(--text)]">
        {locale === "hi"
          ? "अब आप कैसा महसूस कर रहे हैं?"
          : "How are you feeling now?"}
      </h2>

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

      {submitted && (
        <p className="text-xs text-[var(--text-secondary)]" role="status">
          {locale === "hi"
            ? "आपकी प्रतिक्रिया दर्ज कर ली गई है।"
            : "Feedback recorded for this session."}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setSubmitted(true)}
          className="min-h-[44px] rounded-full bg-[var(--primary)] px-5 py-2 text-xs font-medium text-white"
        >
          {locale === "hi" ? "समाप्त करें" : "Finish"}
        </button>
        <button
          type="button"
          onClick={onContinueRecovery}
          className="min-h-[44px] rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text)]"
        >
          {locale === "hi" ? "मदद जारी रखें" : "Continue recovery"}
        </button>
        <button
          type="button"
          onClick={onSkip}
          className="min-h-[44px] px-3 py-2 text-xs text-[var(--text-secondary)] underline underline-offset-4"
        >
          {locale === "hi" ? "छोड़ें" : "Skip feedback"}
        </button>
      </div>
    </section>
  );
}
