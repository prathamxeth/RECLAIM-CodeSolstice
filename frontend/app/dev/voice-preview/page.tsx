"use client";

import { useState } from "react";
import { notFound } from "next/navigation";
import { useTheme } from "@/components/ThemeProvider";
import { LocaleProvider, useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";
import { VoiceComposer } from "@/components/voice/VoiceComposer";
import { VoicePlayback } from "@/components/voice/VoicePlayback";
import { SparkAvatar } from "@/components/spark/SparkAvatar";

function VoicePreviewInner() {
  const { theme, toggleTheme } = useTheme();
  const { messages } = useLocale();
  const [text, setText] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);

  return (
    <main className="mx-auto max-w-3xl px-6 py-10 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest opacity-60">
            Dev-Only Bilingual Voice Preview
          </p>
          <h1 className="font-serif text-3xl">{messages.intake.headline}</h1>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSelector />
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[36px] rounded-md border border-[var(--border)] px-3 py-1 text-xs"
          >
            {theme}
          </button>
        </div>
      </header>

      <div className="flex items-center gap-4">
        <SparkAvatar mood="calm" activity="listening" size={56} />
        <p className="text-sm text-[var(--text-secondary)]">
          {messages.intake.supporting}
        </p>
      </div>

      <VoiceComposer
        value={text}
        onChange={setText}
        onSubmit={(val) => setSubmitted(val)}
      />

      {submitted && (
        <section className="space-y-3 rounded-xl border border-[var(--border)] p-4">
          <p className="text-sm">{submitted}</p>
          <VoicePlayback text={submitted} />
        </section>
      )}
    </main>
  );
}

export default function VoicePreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return (
    <LocaleProvider>
      <VoicePreviewInner />
    </LocaleProvider>
  );
}
