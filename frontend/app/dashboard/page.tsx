"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { useTheme } from "@/components/ThemeProvider";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";
import { EditorialReveal } from "@/components/motion/EditorialReveal";
import { SparkReflection } from "@/components/spark/SparkReflection";
import { loadMoodHistory } from "@/lib/emotionalSupport";
import { blurToFocus, PETERIK_EASE } from "@/lib/motion";
import type { SparkMood } from "@/lib/sparkMotion";
import {
  DEV_LAPTOP_CRASH_FIXTURE,
  type RecoveryPlanResponse,
} from "@/lib/recoveryApi";

const PLAN_STORAGE_KEY = "reclaim_active_plan";

export default function DashboardPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { locale, messages } = useLocale();
  const reducedMotion = useReducedMotion();

  const [filter, setFilter] = useState<"active" | "resolved">("active");
  const [plans, setPlans] = useState<RecoveryPlanResponse[]>([]);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [moodHistory, setMoodHistory] = useState<SparkMood[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMoodHistory(loadMoodHistory());
      const collected: RecoveryPlanResponse[] = [];
      try {
        const raw = sessionStorage.getItem(PLAN_STORAGE_KEY);
        if (raw) {
          collected.push(JSON.parse(raw) as RecoveryPlanResponse);
        } else if (process.env.NODE_ENV === "development") {
          collected.push(DEV_LAPTOP_CRASH_FIXTURE);
        }
      } catch {
        // sessionStorage unavailable
      }
      setPlans(collected);

      fetch("/api/proxy/situations")
        .then((res) => {
          if (!res.ok) throw new Error("Unavailable");
          return res.json();
        })
        .then((remote: RecoveryPlanResponse[]) => {
          if (Array.isArray(remote) && remote.length > 0) {
            setPlans(remote);
          }
        })
        .catch(() => {
          setApiNotice("unavailable");
        });
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  const filtered = plans.filter((p) => (p.status ?? "active") === filter);

  const handleContinue = (plan: RecoveryPlanResponse) => {
    try {
      sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan));
    } catch {
      // sessionStorage unavailable
    }
    router.push("/recovery");
  };

  const handleReopen = (id: string) => {
    const next = plans.map((p) =>
      p.id === id ? { ...p, status: "active" as const } : p
    );
    setPlans(next);
    const updated = next.find((p) => p.id === id);
    if (updated) {
      try {
        sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // sessionStorage unavailable
      }
    }
    setFilter("active");
  };

  return (
    <div className="flex min-h-dvh flex-col justify-between px-6 py-6 sm:px-10 sm:py-8 lg:px-16 lg:py-10">
      {/* Header */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <Link href="/" aria-label="Back to RECLAIM welcome">
          <Image
            src="/reclaim-wordmark.png"
            alt="RECLAIM"
            width={136}
            height={44}
            priority
            className="h-7 w-auto sm:h-8"
          />
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/intake"
            className="inline-flex min-h-[44px] items-center rounded-full bg-[var(--primary)] px-4 py-1.5 text-xs font-medium text-white transition-transform duration-150 hover:translate-x-0.5 sm:text-sm"
          >
            {messages.common.newSituation}
          </Link>
          <LanguageSelector />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="min-h-[44px] rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)]"
          >
            {theme === "dark" ? messages.common.light : messages.common.dark}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto my-auto w-full max-w-3xl py-10 sm:py-14">
        <EditorialReveal>
          <h1 className="font-[family-name:var(--font-serif)] text-4xl leading-[1.12] tracking-tight text-[var(--text)] sm:text-5xl">
            {messages.dashboard.headline}
          </h1>
        </EditorialReveal>

        {/* Active / Resolved Segmented Navigation */}
        <div
          role="tablist"
          aria-label="Filter recovery situations"
          className="mt-8 inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1"
        >
          {(["active", "resolved"] as const).map((tab) => {
            const selected = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setFilter(tab)}
                className={`rounded-full px-4 py-1.5 text-xs font-medium capitalize transition-colors sm:text-sm ${
                  selected
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text)]"
                }`}
              >
                {tab === "active"
                  ? messages.dashboard.activeTab
                  : messages.dashboard.resolvedTab}
              </button>
            );
          })}
        </div>

        {apiNotice && (
          <p className="mt-4 text-xs text-[var(--text-secondary)]">
            {messages.dashboard.loadError}
          </p>
        )}

        <SparkReflection history={moodHistory} />

        {/* Editorial Rows */}
        <div className="mt-6 border-t border-[var(--border)]">
          {filtered.length === 0 ? (
            <div className="py-10 space-y-4">
              <p className="text-base text-[var(--text-secondary)]">
                {filter === "active"
                  ? messages.dashboard.emptyActive
                  : messages.dashboard.emptyResolved}
              </p>
              {filter === "active" && (
                <Link
                  href="/intake"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--primary)] px-5 py-2.5 text-sm font-medium text-white"
                >
                  {messages.dashboard.startSituation}
                </Link>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {filtered.map((item) => {
                const done = item.actions.filter((a) => a.completed).length;
                const total = item.actions.length;
                const pct = total > 0 ? Math.round((done / total) * 100) : 0;

                return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      {item.isDevFixture && (
                        <span className="block text-[11px] font-medium text-[var(--accent-gold)]">
                          DEV FIXTURE — Not genuine AI output
                        </span>
                      )}
                      <h2 className="text-lg font-medium text-[var(--text)]">
                        {item.title}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleDateString(
                              locale === "hi" ? "hi-IN" : "en-IN"
                            )
                          : locale === "hi"
                            ? "आज"
                            : "Today"}{" "}
                        · {done}/{total} ({pct}%)
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {filter === "resolved" && (
                        <button
                          type="button"
                          onClick={() => handleReopen(item.id)}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--primary)]"
                        >
                          {messages.dashboard.reopen}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleContinue(item)}
                        className="min-h-[44px] rounded-full bg-[var(--primary)] px-4 py-2 text-xs font-medium text-white"
                      >
                        {messages.dashboard.continueRecovery}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
        RECLAIM — CodeSolstice NSUT
      </footer>
    </div>
  );
}
