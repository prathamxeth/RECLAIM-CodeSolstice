"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";

interface RecoveryProgressProps {
  completed: number;
  total: number;
  className?: string;
}

export function RecoveryProgress({
  completed,
  total,
  className = "",
}: RecoveryProgressProps) {
  const target = total > 0 ? Math.round((completed / total) * 100) : 0;
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(target);
  const displayRef = useRef(target);

  useEffect(() => {
    if (reduced) return;
    const start = displayRef.current;
    const diff = target - start;
    if (diff === 0) return;

    const duration = 280;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(start + diff * eased);
      displayRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, reduced]);

  return <span className={className}>{reduced ? target : display}%</span>;
}
