"use client";

import { motion, useReducedMotion } from "motion/react";
import { MOTION_DURATIONS, RECLAIM_EASE } from "@/lib/motion";

interface CompletionSparkProps {
  active: boolean;
}

const SPARK_ANGLES = [0, 60, 120, 180, 240, 300];

export function CompletionSpark({ active }: CompletionSparkProps) {
  const reduced = useReducedMotion();
  if (!active || reduced) return null;

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      {SPARK_ANGLES.map((deg) => (
        <motion.span
          key={deg}
          initial={{ opacity: 0.9, scale: 0.4, x: 0, y: 0 }}
          animate={{
            opacity: 0,
            scale: 1,
            x: Math.cos((deg * Math.PI) / 180) * 14,
            y: Math.sin((deg * Math.PI) / 180) * 14,
          }}
          transition={{ duration: MOTION_DURATIONS.particle, ease: RECLAIM_EASE }}
          className="absolute h-1 w-1 rounded-full bg-[var(--accent-gold)]"
        />
      ))}
    </span>
  );
}
