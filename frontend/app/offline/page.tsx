"use client";

import Link from "next/link";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";

export default function OfflinePage() {
  const { messages } = useLocale();

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <LanguageSelector />
      <h1 className="font-serif text-3xl text-[var(--text-primary)]">
        {messages.common.offlineTitle}
      </h1>
      <p className="text-sm text-[var(--text-secondary)]">
        {messages.common.offlineBody}
      </p>
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center rounded-md border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-primary)]"
      >
        {messages.common.backToWelcome}
      </Link>
    </main>
  );
}
