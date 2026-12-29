"use client";

import React from "react";
import { SparkAvatar } from "@/components/spark/SparkAvatar";
import type { SparkMood } from "@/lib/sparkMotion";

export const PICKER_MOODS: { id: SparkMood; label: string }[] = [
  { id: "sad", label: "Sad" },
  { id: "anxious", label: "Anxious" },
  { id: "frustrated", label: "Frustrated" },
  { id: "overwhelmed", label: "Overwhelmed" },
  { id: "calm", label: "Calm" },
  { id: "hopeful", label: "Hopeful" },
  { id: "happy", label: "Happy" },
  { id: "unsure", label: "Not sure" },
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
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PICKER_MOODS.map((item) => {
          const active = selected === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-pressed={active}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors sm:text-sm ${
                active
                  ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--text)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--primary)] hover:text-[var(--text)]"
              }`}
            >
              <SparkAvatar mood={item.id} size={28} intensity="gentle" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {showSkip && (
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="text-xs text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text)]"
        >
          Skip for now
        </button>
      )}
    </div>
  );
}
