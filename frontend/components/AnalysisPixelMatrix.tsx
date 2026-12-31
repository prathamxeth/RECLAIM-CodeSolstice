"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { RAGThinkingIndicator } from "@/components/motion/RAGThinkingIndicator";
import { PETERIK_EASE } from "@/lib/motion";

export type PixelMatrixStage =
  | "understanding"
  | "retrieving"
  | "grounding"
  | "planning"
  | "ready"
  | "unavailable";

const PATTERNS: Record<PixelMatrixStage, string[]> = {
  understanding: [
    "0011100",
    "0100010",
    "1001001",
    "1011101",
    "1001001",
    "0100010",
    "0011100",
  ],
  retrieving: [
    "1111111",
    "1000001",
    "1011101",
    "1010101",
    "1011101",
    "1000001",
    "1111111",
  ],
  grounding: [
    "1000001",
    "0100010",
    "0010100",
    "0001000",
    "0010100",
    "0100010",
    "1000001",
  ],
  planning: [
    "1100000",
    "1111111",
    "0000000",
    "1100000",
    "1111100",
    "0000000",
    "1111110",
  ],
  ready: [
    "0000001",
    "0000011",
    "1000110",
    "1101100",
    "0111000",
    "0010000",
    "0000000",
  ],
  unavailable: [
    "0001000",
    "0010100",
    "0100010",
    "1001001",
    "1001001",
    "1000001",
    "1111111",
  ],
};

const STAGE_COLOR: Record<PixelMatrixStage, string> = {
  understanding: "var(--primary)",
  retrieving: "var(--primary)",
  grounding: "var(--accent-gold)",
  planning: "var(--primary)",
  ready: "var(--success)",
  unavailable: "var(--accent-gold)",
};

interface AnalysisPixelMatrixProps {
  stage: PixelMatrixStage;
  isIndeterminate?: boolean;
}

export function AnalysisPixelMatrix({
  stage,
  isIndeterminate = true,
}: AnalysisPixelMatrixProps) {
  const reducedMotion = useReducedMotion();
  const pattern = PATTERNS[stage];
  const color = STAGE_COLOR[stage];

  return (
    <div
      className="relative inline-flex items-center justify-center overflow-hidden rounded-full p-3"
      role="img"
      aria-label={`Analysis stage: ${stage}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-55"
      >
        <RAGThinkingIndicator stage={stage} size="100%" />
      </div>
      <div className="relative z-10 inline-grid grid-cols-7 gap-1.5">
      {pattern.map((row, r) =>
        [...row].map((cell, c) => {
          const active = cell === "1";
          if (!active) {
            return (
              <span
                key={`${r}-${c}`}
                className="flex h-2.5 w-2.5 items-center justify-center select-none font-mono text-[10px] leading-none text-[var(--cross-inactive)]"
                aria-hidden="true"
              >
                +
              </span>
            );
          }

          return (
            <motion.span
              key={`${r}-${c}-${stage}`}
              initial={reducedMotion ? false : { opacity: 0.3, scale: 0.7 }}
              animate={
                reducedMotion ||
                !isIndeterminate ||
                stage === "ready" ||
                stage === "unavailable"
                  ? { opacity: 1, scale: 1 }
                  : { opacity: [0.35, 1, 0.35], scale: [0.85, 1.12, 0.85] }
              }
              transition={
                reducedMotion ||
                !isIndeterminate ||
                stage === "ready" ||
                stage === "unavailable"
                  ? { duration: 0.35, delay: c * 0.04, ease: PETERIK_EASE }
                  : {
                      duration: 1.3,
                      repeat: Infinity,
                      delay: (Math.abs(r - 3) + Math.abs(c - 3)) * 0.07,
                      ease: "easeInOut",
                    }
              }
              style={{ color }}
              className="flex h-2.5 w-2.5 items-center justify-center select-none font-mono text-[10px] font-bold leading-none"
              aria-hidden="true"
            >
              +
            </motion.span>
          );
        })
      )}
      </div>
    </div>
  );
}
