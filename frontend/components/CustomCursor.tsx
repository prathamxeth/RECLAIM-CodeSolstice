"use client";

import React, { useEffect, useState } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";

type CursorMode = "default" | "interactive" | "native";

export function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<CursorMode>("default");
  const [pressed, setPressed] = useState(false);

  const mouseX = useMotionValue(-100);
  const mouseY = useMotionValue(-100);
  const smoothX = useSpring(mouseX, { stiffness: 520, damping: 36, mass: 0.4 });
  const smoothY = useSpring(mouseY, { stiffness: 520, damping: 36, mass: 0.4 });

  useEffect(() => {
    const finePointer = window.matchMedia("(pointer: fine) and (hover: hover)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const forcedColors = window.matchMedia("(forced-colors: active)");

    const updateEnabled = () => {
      setEnabled(
        finePointer.matches && !reducedMotion.matches && !forcedColors.matches
      );
    };

    updateEnabled();
    finePointer.addEventListener("change", updateEnabled);
    reducedMotion.addEventListener("change", updateEnabled);
    forcedColors.addEventListener("change", updateEnabled);

    return () => {
      finePointer.removeEventListener("change", updateEnabled);
      reducedMotion.removeEventListener("change", updateEnabled);
      forcedColors.removeEventListener("change", updateEnabled);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const handleMove = (e: PointerEvent) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      setVisible(true);

      const target = e.target as HTMLElement | null;
      if (!target) {
        setMode("default");
        return;
      }

      if (
        target.closest(
          "input, textarea, select, [contenteditable='true'], [disabled], [aria-disabled='true']"
        )
      ) {
        setMode("native");
        return;
      }

      if (target.closest("a, button, [role='button']")) {
        setMode("interactive");
        return;
      }

      setMode("default");
    };

    const handleLeave = () => setVisible(false);
    const handleDown = () => setPressed(true);
    const handleUp = () => setPressed(false);

    window.addEventListener("pointermove", handleMove, { passive: true });
    document.addEventListener("mouseleave", handleLeave);
    window.addEventListener("pointerdown", handleDown);
    window.addEventListener("pointerup", handleUp);

    return () => {
      window.removeEventListener("pointermove", handleMove);
      document.removeEventListener("mouseleave", handleLeave);
      window.removeEventListener("pointerdown", handleDown);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [enabled, mouseX, mouseY]);

  if (!enabled || !visible || mode === "native") {
    return null;
  }

  const isInteractive = mode === "interactive";
  const scale = pressed ? 0.82 : isInteractive ? 1.25 : 1;

  return (
    <motion.div
      aria-hidden="true"
      style={{
        x: smoothX,
        y: smoothY,
        translateX: "-50%",
        translateY: "-50%",
      }}
      animate={{ scale }}
      transition={{ duration: 0.14 }}
      className="pointer-events-none fixed left-0 top-0 z-[9999] flex items-center justify-center"
    >
      {isInteractive ? (
        /* Golden four-point sparkle over interactive elements */
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z"
            fill="var(--sparkle-gold)"
          />
        </svg>
      ) : (
        /* Minimal Cobalt editorial pixel cross */
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path
            d="M7 1V13M1 7H13"
            stroke="var(--primary)"
            strokeWidth="2"
            strokeLinecap="square"
          />
        </svg>
      )}
    </motion.div>
  );
}
