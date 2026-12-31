"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { PixelCrossGrid } from "@/components/PixelCrossGrid";
import { SplashScreen } from "@/components/SplashScreen";
import { Spark3D } from "@/components/spark/Spark3D";
import { AmbientStrands } from "@/components/motion/AmbientStrands";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";
import { EditorialReveal } from "@/components/motion/EditorialReveal";
import BlurText from "@/components/BlurText";
import FadeContent from "@/components/FadeContent";

export default function WelcomePage() {
  const { locale, messages } = useLocale();
  const reducedMotion = useReducedMotion();
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((r) => {
        if (!cancelled && r.ok) setIsAuthenticated(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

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
          {locale === "hi" ? "नमस्ते," : "Hello,"}
        </motion.p>

        <div className="relative my-7 flex flex-wrap items-center gap-6 sm:my-9">
          <AmbientStrands className="absolute -inset-x-10 -inset-y-8 w-[120%] max-w-none" />
          <PixelCrossGrid />
          <Spark3D state="welcome" size="clamp(130px, 18vw, 260px)" />
        </div>

        <EditorialReveal>
          <BlurText
            as="h1"
            text={messages.welcome.headline}
            delay={45}
            animateBy="words"
            direction="top"
            className="font-[family-name:var(--font-serif)] text-4xl leading-[1.12] tracking-tight text-[var(--text)] sm:text-6xl"
          />
        </EditorialReveal>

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
          {messages.welcome.subheadline}
        </motion.p>

        <FadeContent blur duration={0.45} delay={0.2} trigger="mount">
          <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href={isAuthenticated ? "/intake" : "/login?next=/intake"}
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
          {!isAuthenticated && (
            <Link
              href="/login?next=/dashboard"
              className="inline-flex min-h-[48px] items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-sm font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)] sm:text-base"
            >
              {locale === "hi" ? "साइन इन करें" : "Sign in"}
            </Link>
          )}
          </div>
        </FadeContent>
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
        RECLAIM — CodeSolstice NSUT
      </footer>
    </div>
  );
}
