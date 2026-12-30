"use client";

import React from "react";
import { useLocale } from "@/components/LocaleProvider";
import { SparkAvatar } from "@/components/spark/SparkAvatar";
import type { SparkMood } from "@/lib/sparkMotion";

export const PICKER_MOODS: { id: SparkMood; label: string; hiLabel: string }[] = [
  { id: "sad", label: "Sad", hiLabel: "उदास" },
  { id: "anxious", label: "Anxious", hiLabel: "चिंतित" },
  { id: "frustrated", label: "Frustrated", hiLabel: "निराश" },
  { id: "overwhelmed", label: "Overwhelmed", hiLabel: "अभिभूत" },
  { id: "calm", label: "Calm", hiLabel: "शांत" },
  { id: "hopeful", label: "Hopeful", hiLabel: "आशावान" },
  { id: "happy", label: "Happy", hiLabel: "खुश" },
  { id: "unsure", label: "Not sure", hiLabel: "पता नहीं" },
];

interface SparkMoodPickerProps {
  selected: SparkMood | null;
  onSelect: (mood: SparkMood | null) => void;
  showSkip?: boolean;
}

export function SparkMoodPicker({
  selected,
  onSelect,
  showSkip = true,
}: SparkMoodPickerProps) {
  const { locale } = useLocale();
  return (
    <div className="min-w-0 space-y-3">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(132px,1fr))] gap-2.5">
        {PICKER_MOODS.map((item) => {
          const active = selected === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-pressed={active}
              className={`flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] sm:text-sm ${
                active
                  ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--text)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--primary)] hover:text-[var(--text)]"
              }`}
            >
              <span className="shrink-0">
                <SparkAvatar mood={item.id} size={28} intensity="gentle" />
              </span>
              <span className="min-w-0 break-words leading-snug">
                {locale === "hi" ? item.hiLabel : item.label}
              </span>
            </button>
          );
        })}
      </div>

      {showSkip && (
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="min-h-[44px] text-xs text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text)]"
        >
          {locale === "hi" ? "अभी छोड़ें" : "Skip for now"}
        </button>
      )}
    </div>
  );
}
