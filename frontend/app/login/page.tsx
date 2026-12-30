"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "@/components/ThemeProvider";
import { useLocale } from "@/components/LocaleProvider";
import { LanguageSelector } from "@/components/voice/LanguageSelector";

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { locale, messages } = useLocale();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const endpoint =
      mode === "login" ? "/api/auth/login" : "/api/auth/register";
    const payload =
      mode === "login"
        ? { email, password }
        : { email, password, full_name: fullName || undefined };

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.detail ||
            (locale === "hi" ? "प्रमाणीकरण विफल रहा।" : "Authentication failed")
        );
      }
      const params = new URLSearchParams(window.location.search);
      const nextParam = params.get("next");
      const safeNext =
        nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
          ? nextParam
          : "/dashboard";
      router.push(safeNext);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : locale === "hi"
            ? "अभी साइन इन नहीं हो पा रहा है।"
            : "Unable to sign in right now."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col justify-between px-6 py-6 sm:px-10 sm:py-8 lg:px-16 lg:py-10">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <Link
          href="/"
          aria-label={messages.common.backToWelcome}
          className="inline-flex min-h-[44px] items-center"
        >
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
          <LanguageSelector />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="min-h-[44px] rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)]"
          >
            {theme === "dark" ? messages.common.light : messages.common.dark}
          </button>
        </div>
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-10">
        <h1 className="font-[family-name:var(--font-serif)] text-4xl text-[var(--text)]">
          {mode === "login"
            ? messages.login.signInTitle
            : messages.login.registerTitle}
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          {mode === "login"
            ? messages.login.signInSubtitle
            : messages.login.registerSubtitle}
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          {mode === "register" && (
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={messages.login.nameLabel}
              aria-label={messages.login.nameLabel}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text)] focus:border-[var(--primary)] focus:outline-none"
            />
          )}

          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={messages.login.emailLabel}
            aria-label={messages.login.emailLabel}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text)] focus:border-[var(--primary)] focus:outline-none"
          />

          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={messages.login.passwordLabel}
            aria-label={messages.login.passwordLabel}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text)] focus:border-[var(--primary)] focus:outline-none"
          />

          {error && (
            <p role="alert" className="text-xs text-[var(--error)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-full bg-[var(--primary)] py-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {loading
              ? locale === "hi"
                ? "कृपया प्रतीक्षा करें..."
                : "Please wait..."
              : mode === "login"
                ? messages.login.signInButton
                : messages.login.registerButton}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError(null);
          }}
          className="mt-5 min-h-[44px] text-xs text-[var(--text-secondary)] underline underline-offset-4"
        >
          {mode === "login"
            ? messages.login.switchToRegister
            : messages.login.switchToLogin}
        </button>
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
        RECLAIM — CodeSolstice NSUT
      </footer>
    </div>
  );
}
