"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { PixelCrossGrid } from "@/components/PixelCrossGrid";
import { SplashScreen } from "@/components/SplashScreen";
import { SparkAvatar } from "@/components/spark/SparkAvatar";
import { useTheme } from "@/components/ThemeProvider";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";

export default function WelcomePage() {
  const { theme, toggleTheme } = useTheme();
  const { messages } = useLocale();
  const reducedMotion = useReducedMotion();

  return (
    <div className="flex min-h-dvh flex-col justify-between px-6 py-6 sm:px-10 sm:py-8 lg:px-16 lg:py-10">
      <SplashScreen />
      {/* Top Bar: RECLAIM Wordmark (Left) + Onboarding Progress & Theme Control (Right) */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <Image
            src="/reclaim-wordmark.png"
            alt="RECLAIM"
            width={136}
            height={44}
            priority
            className="h-7 w-auto sm:h-8"
          />
        </motion.div>

        <div className="flex items-center gap-4">
          {/* Functional onboarding progress indicator */}
          <div
            className="flex items-center gap-1.5"
            aria-label="Onboarding step 1 of 3"
          >
            <span className="h-1.5 w-5 rounded-full bg-[var(--primary)]" />
            <span className="h-1.5 w-2 rounded-full bg-[var(--border)]" />
            <span className="h-1.5 w-2 rounded-full bg-[var(--border)]" />
          </div>

          <LanguageSelector />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)]"
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>
      </header>

      {/* Main Editorial Content */}
      <main className="mx-auto my-auto flex w-full max-w-3xl flex-col items-start py-10 sm:py-14">
        <motion.p
          initial={
            reducedMotion ? false : { opacity: 0, filter: "blur(6px)", y: 6 }
          }
          animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="font-[family-name:var(--font-serif)] text-3xl text-[var(--text-secondary)] sm:text-4xl"
        >
          Hello,
        </motion.p>

        <div className="my-7 flex items-center gap-6 sm:my-9">
          <PixelCrossGrid />
          <SparkAvatar mood="hopeful" activity="supporting" size={68} />
        </div>

        <h1 className="font-[family-name:var(--font-serif)] text-4xl leading-[1.08] tracking-tight text-[var(--text)] sm:text-6xl">
          <motion.span
            initial={
              reducedMotion ? false : { opacity: 0, filter: "blur(8px)", y: 8 }
            }
            animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
            transition={{
              duration: 0.5,
              delay: reducedMotion ? 0 : 0.12,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="block font-normal"
          >
            Things go wrong.
          </motion.span>
          <motion.span
            initial={
              reducedMotion ? false : { opacity: 0, filter: "blur(8px)", y: 8 }
            }
            animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
            transition={{
              duration: 0.5,
              delay: reducedMotion ? 0 : 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="block italic"
          >
            You can move forward.
          </motion.span>
        </h1>

        <motion.p
          initial={reducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.45,
            delay: reducedMotion ? 0 : 0.36,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="mt-6 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg"
        >
          <span className="font-medium text-[var(--accent-gold)]">
            Understand what happened
          </span>
          , find the{" "}
          <span className="font-medium text-[var(--primary)]">
            right next steps
          </span>
          , and{" "}
          <span className="font-medium text-[var(--success)]">
            take back control
          </span>{" "}
          — one step at a time.
        </motion.p>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.45,
            delay: reducedMotion ? 0 : 0.46,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="mt-8 flex flex-col items-start gap-3"
        >
          <Link
            href="/intake"
            className="group inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[var(--primary)] px-6 py-3 text-sm font-medium text-white transition-transform duration-150 hover:translate-x-0.5 sm:text-base"
          >
            <span>{messages.common.getStarted}</span>
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-150 group-hover:translate-x-1"
            >
              →
            </span>
          </Link>
        </motion.div>
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
        RECLAIM — CodeSolstice NSUT
      </footer>
    </div>
  );
}
