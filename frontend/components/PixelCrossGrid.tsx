"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";

const COLS = 11;
const ROWS = 5;

// Rising recovery path coordinates: [row, col, semanticColorVar, stepOrder]
const PATH_CELLS: Record<string, { color: string; order: number }> = {
  "4-1": { color: "var(--primary)", order: 0 },
  "4-2": { color: "var(--primary)", order: 1 },
  "3-2": { color: "var(--primary)", order: 2 },
  "3-3": { color: "var(--accent-gold)", order: 3 },
  "3-4": { color: "var(--accent-gold)", order: 4 },
  "2-4": { color: "var(--accent-gold)", order: 5 },
  "2-5": { color: "var(--primary)", order: 6 },
  "2-6": { color: "var(--primary)", order: 7 },
  "1-6": { color: "var(--primary)", order: 8 },
  "1-7": { color: "var(--success)", order: 9 },
  "1-8": { color: "var(--success)", order: 10 },
  "0-8": { color: "var(--success)", order: 11 },
  "0-9": { color: "var(--success)", order: 12 },
};

export function PixelCrossGrid() {
  const reducedMotion = useReducedMotion();

  return (
    <div
      className="inline-grid grid-cols-11 gap-2.5 sm:gap-3"
      role="img"
      aria-label="Animated pixel-cross grid forming a rising recovery path"
    >
      {Array.from({ length: ROWS }).map((_, r) =>
        Array.from({ length: COLS }).map((__, c) => {
          const key = `${r}-${c}`;
          const active = PATH_CELLS[key];

          if (!active) {
            return (
              <span
                key={key}
                className="flex h-3.5 w-3.5 items-center justify-center select-none font-mono text-xs leading-none text-[var(--cross-inactive)] sm:h-4 sm:w-4 sm:text-sm"
                aria-hidden="true"
              >
                +
              </span>
            );
          }

          return (
            <motion.span
              key={key}
              initial={
                reducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0.25, scale: 0.75 }
              }
              animate={{ opacity: 1, scale: 1 }}
              transition={{
                duration: reducedMotion ? 0 : 0.35,
                delay: reducedMotion ? 0 : 0.18 + active.order * 0.055,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ color: active.color }}
              className="flex h-3.5 w-3.5 items-center justify-center select-none font-mono text-xs font-bold leading-none sm:h-4 sm:w-4 sm:text-sm"
              aria-hidden="true"
            >
              +
            </motion.span>
          );
        })
      )}
    </div>
  );
}
