"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useLocale } from "@/components/LocaleProvider";
import { TechText } from "@/components/motion/TechText";
import { MOTION_DURATIONS, RECLAIM_EASE } from "@/lib/motion";

export type RagStage =
  | "understanding"
  | "retrieving"
  | "grounding"
  | "planning"
  | "ready"
  | "unavailable";

export const RAG_STAGE_LABELS: Record<RagStage, string> = {
  understanding: "Understanding what happened…",
  retrieving: "Finding relevant guidance…",
  grounding: "Connecting the information…",
  planning: "Preparing your next steps…",
  ready: "Your plan is ready.",
  unavailable: "We couldn't finish your plan.",
};

interface StatusTransitionProps {
  stage: RagStage;
  className?: string;
}

export function StatusTransition({ stage, className = "" }: StatusTransitionProps) {
  const reduced = useReducedMotion();
  const { messages } = useLocale();
  const label = messages.analysis[stage] ?? RAG_STAGE_LABELS[stage];

  return (
    <div aria-live="polite" aria-atomic="true" className={className}>
      <AnimatePresence mode="wait">
        <motion.span
          key={stage}
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={{ duration: MOTION_DURATIONS.textTransition, ease: RECLAIM_EASE }}
          className="inline-block"
        >
          <TechText text={label} />
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
