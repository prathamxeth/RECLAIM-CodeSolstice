"use client";

import React from "react";
import { SparkAvatar } from "@/components/spark/SparkAvatar";
import { SparkMoodPicker } from "@/components/spark/SparkMoodPicker";
import type { SparkMood } from "@/lib/sparkMotion";

interface SparkCheckInProps {
  heading: string;
  supportingText: string;
  selected: SparkMood | null;
  onSelect: (mood: SparkMood | null) => void;
}

export function SparkCheckIn({
  heading,
  supportingText,
  selected,
  onSelect,
}: SparkCheckInProps) {
  return (
    <section
      aria-label={heading}
      className="w-full space-y-4 border-t border-[var(--border)] pt-6"
    >
      <div className="flex items-center gap-4">
        <SparkAvatar
          mood={selected ?? "neutral"}
          activity="listening"
          size={64}
        />
        <div>
          <h2 className="font-[family-name:var(--font-serif)] text-2xl text-[var(--text)]">
            {heading}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] sm:text-sm">
            {supportingText}
          </p>
        </div>
      </div>

      <SparkMoodPicker selected={selected} onSelect={onSelect} />
    </section>
  );
}
