"use client";

import Link from "next/link";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";

export default function OfflinePage() {
  const { locale, messages } = useLocale();

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <LanguageSelector />
      <h1 className="font-serif text-3xl text-[var(--text-primary)]">
        {messages.common.offlineTitle}
      </h1>
      <p className="text-sm text-[var(--text-secondary)]">
        {messages.common.offlineBody}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex min-h-[44px] items-center rounded-full bg-[var(--primary)] px-5 py-2 text-sm font-medium text-white"
        >
          {locale === "hi" ? "कनेक्शन पुनः प्रयास करें" : "Retry connection"}
        </button>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-primary)]"
        >
          {messages.common.backToWelcome}
        </Link>
      </div>
    </main>
  );
}
