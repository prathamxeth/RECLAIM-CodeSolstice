"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { MOTION_DURATIONS, PETERIK_EASE } from "@/lib/motion";

const SPLASH_SESSION_KEY = "reclaim_splash_played";

export function SplashScreen() {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState<boolean>(true);

  useEffect(() => {
    let alreadyPlayed = false;
    try {
      alreadyPlayed = sessionStorage.getItem(SPLASH_SESSION_KEY) === "true";
    } catch {
      // sessionStorage unavailable
    }

    const duration = alreadyPlayed
      ? 0
      : reducedMotion
        ? 250
        : MOTION_DURATIONS.splashTotalMs;
    const timer = setTimeout(() => {
      if (!alreadyPlayed) {
        try {
          sessionStorage.setItem(SPLASH_SESSION_KEY, "true");
        } catch {
          // sessionStorage unavailable
        }
      }
      setVisible(false);
    }, duration);
    return () => clearTimeout(timer);
  }, [reducedMotion]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="reclaim-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.32, ease: PETERIK_EASE }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--bg)]"
          aria-hidden="true"
        >
          <div className="flex flex-col items-center gap-5">
            {/* Cobalt & Gold pixel-cross illumination + R glyph */}
            <div className="relative flex items-center justify-center">
              <motion.span
                initial={reducedMotion ? false : { opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, delay: 0.05, ease: PETERIK_EASE }}
                className="absolute -left-7 -top-4 font-mono text-sm font-bold text-[var(--primary)]"
              >
                +
              </motion.span>
              <motion.span
                initial={reducedMotion ? false : { opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, delay: 0.15, ease: PETERIK_EASE }}
                className="absolute -right-7 -bottom-3 font-mono text-sm font-bold text-[var(--accent-gold)]"
              >
                +
              </motion.span>

              <motion.div
                initial={
                  reducedMotion
                    ? false
                    : { opacity: 0, scale: 0.9, filter: "blur(6px)" }
                }
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                transition={{ duration: 0.42, ease: PETERIK_EASE }}
              >
                <Image
                  src="/icon-192.png"
                  alt=""
                  width={64}
                  height={64}
                  priority
                  className="h-16 w-16 rounded-2xl"
                />
              </motion.div>
            </div>

            {/* Wordmark reveal */}
            <motion.div
              initial={
                reducedMotion
                  ? false
                  : { opacity: 0, y: 6, filter: "blur(6px)" }
              }
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{
                duration: 0.4,
                delay: reducedMotion ? 0 : 0.22,
                ease: PETERIK_EASE,
              }}
            >
              <Image
                src="/reclaim-wordmark.png"
                alt=""
                width={140}
                height={44}
                priority
                className="h-7 w-auto"
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
