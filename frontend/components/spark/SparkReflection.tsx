"use client";

import React from "react";
import { SparkAvatar } from "@/components/spark/SparkAvatar";
import type { SparkMood } from "@/lib/sparkMotion";

interface SparkReflectionProps {
  history: SparkMood[];
}

export function SparkReflection({ history }: SparkReflectionProps) {
  if (history.length === 0) return null;

  const first = history[0];
  const latest = history[history.length - 1];

  return (
    <div className="mt-4 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
      <SparkAvatar mood={latest} activity="supporting" size={36} />
      <p className="text-xs text-[var(--text-secondary)] sm:text-sm">
        {history.length > 1 ? (
          <>
            Earlier: <span className="capitalize text-[var(--text)]">{first}</span>{" "}
            · Latest:{" "}
            <span className="capitalize text-[var(--text)]">{latest}</span>
          </>
        ) : (
          <>
            Check-in:{" "}
            <span className="capitalize text-[var(--text)]">{latest}</span>
          </>
        )}
      </p>
    </div>
  );
}
