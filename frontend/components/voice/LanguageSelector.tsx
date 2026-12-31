"use client";

import { useLocale } from "@/components/LocaleProvider";

export function LanguageSelector({ className = "" }: { className?: string }) {
  const { locale, setLocale } = useLocale();

  return (
    <div
      role="group"
      aria-label="Interface language"
      className={`inline-flex items-center rounded-md border border-[var(--border)] p-0.5 text-xs ${className}`}
    >
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={`min-h-[36px] rounded px-2.5 py-1 transition-colors active:scale-95 ${
          locale === "en"
            ? "bg-[var(--primary)] text-white shadow-sm"
            : "text-[var(--text-secondary)] hover:text-[var(--text)]"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale("hi")}
        className={`min-h-[36px] rounded px-2.5 py-1 transition-colors active:scale-95 ${
          locale === "hi"
            ? "bg-[var(--primary)] text-white shadow-sm"
            : "text-[var(--text-secondary)] hover:text-[var(--text)]"
        }`}
      >
        हिन्दी
      </button>
    </div>
  );
}
