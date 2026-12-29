"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { MOTION_DURATIONS, RECLAIM_EASE } from "@/lib/motion";

interface EditorialRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

export function EditorialReveal({
  children,
  className = "",
  delay = 0,
}: EditorialRevealProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0.9, filter: "blur(2px)", y: 5 }}
      animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
      transition={{
        duration: MOTION_DURATIONS.textTransition,
        delay,
        ease: RECLAIM_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
