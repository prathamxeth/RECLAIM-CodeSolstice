"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

interface AppShellProps {
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/intake", label: "Start recovery" },
];

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b-2 border-[#111111] bg-[#F5F1E6]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-bold tracking-tight text-[#111111]"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center border-2 border-[#111111] bg-[#00CFE5] font-[family-name:var(--font-jetbrains-mono)] text-sm font-bold shadow-[2px_2px_0px_#111111]">
                R
              </span>
              <span className="text-lg font-bold tracking-tight">RECLAIM</span>
            </Link>
            <span className="hidden border border-[#111111] bg-[#111111] px-2 py-0.5 font-[family-name:var(--font-jetbrains-mono)] text-[11px] font-medium text-[#F5F1E6] sm:inline-block">
              04 — WORST DAY EVER
            </span>
          </div>

          <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-3">
            {NAV_ITEMS.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`neo-btn px-3 py-1.5 text-xs font-bold uppercase tracking-wide sm:text-sm ${
                    isActive
                      ? "bg-[#FFDB00] text-[#111111]"
                      : "bg-[#FFFDF8] text-[#111111]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {children}
      </main>

      <footer className="border-t-2 border-[#111111] bg-[#FFFDF8]">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 text-xs text-[#111111] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <p className="font-[family-name:var(--font-jetbrains-mono)] font-bold uppercase">
              RECLAIM — CodeSolstice NSUT Round 2
            </p>
            <p className="max-w-xl text-neutral-700">
              Limitations: RECLAIM does not guarantee file recovery or deadline
              extensions, and does not diagnose mental-health conditions or
              replace professional support.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-[family-name:var(--font-jetbrains-mono)] font-bold">
            <Link href="/intake" className="underline underline-offset-4">
              Intake
            </Link>
            <a
              href="https://github.com/prathamxeth/RECLAIM-CodeSolstice"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
