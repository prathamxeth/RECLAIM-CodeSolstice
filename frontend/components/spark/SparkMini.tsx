"use client";

import React from "react";
import type { SparkMood } from "@/lib/sparkMotion";

interface SparkMiniProps {
  mood?: SparkMood;
  size?: number;
}

export function SparkMini({ mood = "neutral", size = 28 }: SparkMiniProps) {
  const isHappy = mood === "happy" || mood === "hopeful" || mood === "calm";
  const isSad = mood === "sad" || mood === "overwhelmed" || mood === "frustrated";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <radialGradient id="spark-mini-glass" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#86A3FA" />
          <stop offset="65%" stopColor="#CBD8FF" />
          <stop offset="100%" stopColor="#FAFCFF" />
        </radialGradient>
      </defs>
      <path
        d="M16 2 C19.5 9.5, 22.5 12.5, 30 16 C22.5 19.5, 19.5 22.5, 16 30 C12.5 22.5, 9.5 19.5, 2 16 C9.5 12.5, 12.5 9.5, 16 2 Z"
        fill="url(#spark-mini-glass)"
        stroke="#AFC4FF"
        strokeWidth="1.25"
      />
      <circle cx="13.2" cy="14.6" r="1.15" fill="#0F1E42" />
      <circle cx="18.8" cy="14.6" r="1.15" fill="#0F1E42" />
      {isHappy ? (
        <path
          d="M13.5 18 Q16 20.4 18.5 18"
          fill="none"
          stroke="#0F1E42"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      ) : isSad ? (
        <path
          d="M13.8 19.5 Q16 17.6 18.2 19.5"
          fill="none"
          stroke="#0F1E42"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M14 18.4 Q16 19.2 18 18.4"
          fill="none"
          stroke="#0F1E42"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
