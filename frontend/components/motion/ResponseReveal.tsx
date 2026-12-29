"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { MOTION_DURATIONS, RECLAIM_EASE } from "@/lib/motion";

interface ResponseRevealProps {
  children: ReactNode;
  urgent?: boolean;
  delay?: number;
  className?: string;
}

export function ResponseReveal({
  children,
  urgent = false,
  delay = 0,
  className = "",
}: ResponseRevealProps) {
  const reduced = useReducedMotion();

  if (reduced || urgent) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: MOTION_DURATIONS.entrance,
        delay: Math.min(delay, 0.16),
        ease: RECLAIM_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
