"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/LocaleProvider";

interface UserProfile {
  email?: string | null;
  full_name?: string | null;
}

export function AccountMenu() {
  const router = useRouter();
  const { locale } = useLocale();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as UserProfile;
      })
      .then((data) => {
        if (!cancelled && data) setUser(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

  if (!user) return null;

  const displayName =
    user.full_name?.trim() || user.email?.split("@")[0] || "Account";
  const initial = displayName.charAt(0).toUpperCase();

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        throw new Error("Logout failed");
      }
      try {
        sessionStorage.removeItem("reclaim_active_plan");
        sessionStorage.removeItem("reclaim_intake_draft");
        sessionStorage.removeItem("reclaim_spark_mood");
      } catch {
        // sessionStorage unavailable
      }
      setOpen(false);
      router.replace("/login");
      router.refresh();
    } catch {
      setError(
        locale === "hi"
          ? "साइन आउट नहीं हो सका। पुनः प्रयास करें।"
          : "Could not sign out. Try again."
      );
      setSigningOut(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={locale === "hi" ? "खाता मेनू" : "Account menu"}
        className="inline-flex min-h-[44px] max-w-[160px] items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
      >
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[11px] font-semibold text-white"
        >
          {initial}
        </span>
        <span className="hidden truncate sm:inline">{displayName}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-56 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg"
        >
          <div className="border-b border-[var(--border)] pb-2.5">
            <p className="truncate text-xs font-semibold text-[var(--text)]">
              {displayName}
            </p>
            {user.email && (
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                {user.email}
              </p>
            )}
          </div>

          {error && (
            <p className="mt-2 text-[11px] text-[var(--error)]" role="alert">
              {error}
            </p>
          )}

          <button
            type="button"
            role="menuitem"
            disabled={signingOut}
            onClick={() => {
              void handleSignOut();
            }}
            className="mt-2 flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--primary)]/10 disabled:opacity-50"
          >
            <span>
              {signingOut
                ? locale === "hi"
                  ? "साइन आउट हो रहा है..."
                  : "Signing out..."
                : locale === "hi"
                  ? "साइन आउट"
                  : "Sign out"}
            </span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </div>
  );
}
