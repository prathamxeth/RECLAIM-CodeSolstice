"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";

interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>("dark");

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const applySystemTheme = () => {
      const preferred: ThemeMode = media.matches ? "light" : "dark";
      setTheme(preferred);
      document.documentElement.setAttribute("data-theme", preferred);
    };
    const timer = setTimeout(applySystemTheme, 0);
    media.addEventListener("change", applySystemTheme);
    return () => {
      clearTimeout(timer);
      media.removeEventListener("change", applySystemTheme);
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    const href = theme === "light" ? "/favicon-light.png" : "/favicon-dark.png";
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon'][data-adaptive='true']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/png";
      link.setAttribute("data-adaptive", "true");
      document.head.appendChild(link);
    }
    link.href = href;
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      try {
        localStorage.setItem("reclaim_theme", next);
      } catch {
        // localStorage unavailable
      }
      return next;
    });
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
