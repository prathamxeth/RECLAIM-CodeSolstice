"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import enMessages from "@/messages/en.json";
import hiMessages from "@/messages/hi.json";

export type AppLocale = "en" | "hi";
export type SpeechLanguage = "en-IN" | "hi-IN";

const LOCALE_STORAGE_KEY = "reclaim_locale";

const MESSAGES = {
  en: enMessages,
  hi: hiMessages,
} as const;

interface LocaleContextValue {
  locale: AppLocale;
  speechLanguage: SpeechLanguage;
  setLocale: (next: AppLocale) => void;
  setSpeechLanguage: (next: SpeechLanguage) => void;
  messages: typeof enMessages;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>("en");
  const [speechLanguage, setSpeechLanguage] = useState<SpeechLanguage>("en-IN");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
        if (saved === "hi" || saved === "en") {
          setLocaleState(saved);
          setSpeechLanguage(saved === "hi" ? "hi-IN" : "en-IN");
          document.documentElement.lang = saved;
        }
      } catch {
        // localStorage unavailable
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    setSpeechLanguage(next === "hi" ? "hi-IN" : "en-IN");
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // localStorage unavailable
    }
  }, []);

  return (
    <LocaleContext.Provider
      value={{
        locale,
        speechLanguage,
        setLocale,
        setSpeechLanguage,
        messages: MESSAGES[locale],
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    return {
      locale: "en",
      speechLanguage: "en-IN",
      setLocale: () => {},
      setSpeechLanguage: () => {},
      messages: enMessages,
    };
  }
  return ctx;
}
