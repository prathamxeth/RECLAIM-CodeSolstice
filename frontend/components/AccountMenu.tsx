"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/LocaleProvider";

export function AccountMenu() {
  const router = useRouter();
  const { locale } = useLocale();
  const [authenticated, setAuthenticated] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((res) => {
        if (!cancelled && res.ok) setAuthenticated(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!authenticated) return null;

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        setSigningOut(false);
        return;
      }
      try {
        sessionStorage.removeItem("reclaim_active_plan");
        sessionStorage.removeItem("reclaim_intake_draft");
        sessionStorage.removeItem("reclaim_spark_mood");
      } catch {
        // sessionStorage unavailable
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  };

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={() => {
        void handleSignOut();
      }}
      className="inline-flex min-h-[44px] items-center rounded-full border border-red-500/35 bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-red-600 transition-colors hover:border-red-500/70 hover:bg-red-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:opacity-50 dark:text-red-400"
    >
      {signingOut
        ? locale === "hi"
          ? "साइन आउट..."
          : "Signing out..."
        : locale === "hi"
          ? "साइन आउट"
          : "Sign out"}
    </button>
  );
}
