"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import type { AnalysisStage } from "@/lib/recoveryApi";
import { PETERIK_EASE } from "@/lib/motion";

const COLS = 11;
const ROWS = 5;

const CHECKMARK_CELLS = new Set([
  "3-2",
  "4-3",
  "3-4",
  "2-5",
  "1-6",
  "0-7",
]);

interface AnalysisPixelMatrixProps {
  stage: AnalysisStage;
  isIndeterminate?: boolean;
}

export function AnalysisPixelMatrix({
  stage,
  isIndeterminate = true,
}: AnalysisPixelMatrixProps) {
  const reducedMotion = useReducedMotion();

  return (
    <div
      className="inline-grid grid-cols-11 gap-2.5 sm:gap-3"
      role="img"
      aria-label={`Analysis stage: ${stage}`}
    >
      {Array.from({ length: ROWS }).map((_, r) =>
        Array.from({ length: COLS }).map((__, c) => {
          const key = `${r}-${c}`;
          const isCheck = stage === "ready" && CHECKMARK_CELLS.has(key);

          let color = "var(--cross-inactive)";
          let active = false;

          if (stage === "ready") {
            if (isCheck) {
              color = "var(--success)";
              active = true;
            }
          } else if (stage === "organizing") {
            if (r >= 1 && r <= 3 && c >= 2 && c <= 8) {
              color = "var(--accent-gold)";
              active = true;
            }
          } else if (stage === "retrieving") {
            if ((r + c) % 2 === 0 && c >= 1 && c <= 9) {
              color = "var(--primary)";
              active = true;
            }
          } else {
            // understanding
            if (r >= 1 && r <= 3 && c >= 3 && c <= 7) {
              color = "var(--primary)";
              active = true;
            }
          }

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
              key={`${key}-${stage}`}
              initial={reducedMotion ? false : { opacity: 0.35, scale: 0.8 }}
              animate={
                reducedMotion || !isIndeterminate || stage === "ready"
                  ? { opacity: 1, scale: 1 }
                  : { opacity: [0.45, 1, 0.45], scale: [0.9, 1.05, 0.9] }
              }
              transition={
                reducedMotion || !isIndeterminate || stage === "ready"
                  ? { duration: 0.3, ease: PETERIK_EASE }
                  : {
                      duration: 1.4,
                      repeat: Infinity,
                      delay: (r * 0.08 + c * 0.04) % 0.6,
                      ease: "easeInOut",
                    }
              }
              style={{ color }}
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
