import { PETERIK_EASE } from "@/lib/motion";

export type SparkMood =
  | "neutral"
  | "happy"
  | "sad"
  | "anxious"
  | "frustrated"
  | "overwhelmed"
  | "calm"
  | "hopeful"
  | "confused"
  | "relieved"
  | "tired"
  | "unsure";

export type SparkActivity =
  | "idle"
  | "listening"
  | "understanding"
  | "thinking"
  | "supporting"
  | "celebrating"
  | "resting"
  | "unavailable";

export const SPARK_TIMINGS = {
  blinkMs: 140,
  expression: 0.45,
  body: 0.68,
  antenna: 0.28,
  breathing: 3.8,
  celebration: 1.0,
  ease: PETERIK_EASE,
} as const;

export interface MoodVisualSpec {
  scaleX: number;
  scaleY: number;
  yOffset: number;
  tiltDeg: number;
  antennaDroop: number;
  sparkleScale: number;
}

export const MOOD_SPECS: Record<SparkMood, MoodVisualSpec> = {
  neutral: { scaleX: 1, scaleY: 1, yOffset: 0, tiltDeg: 0, antennaDroop: 0, sparkleScale: 1 },
  happy: { scaleX: 1.03, scaleY: 0.97, yOffset: -5, tiltDeg: 2, antennaDroop: -4, sparkleScale: 1.2 },
  sad: { scaleX: 0.97, scaleY: 1.02, yOffset: 5, tiltDeg: -3, antennaDroop: 8, sparkleScale: 0.8 },
  anxious: { scaleX: 0.98, scaleY: 1.02, yOffset: 1, tiltDeg: -1.5, antennaDroop: 2, sparkleScale: 0.95 },
  frustrated: { scaleX: 1.05, scaleY: 0.93, yOffset: 2, tiltDeg: 0, antennaDroop: 4, sparkleScale: 0.9 },
  overwhelmed: { scaleX: 1.02, scaleY: 0.95, yOffset: 6, tiltDeg: -2, antennaDroop: 10, sparkleScale: 0.75 },
  calm: { scaleX: 1, scaleY: 1, yOffset: 0, tiltDeg: 0, antennaDroop: 1, sparkleScale: 1 },
  hopeful: { scaleX: 0.99, scaleY: 1.03, yOffset: -4, tiltDeg: 1.5, antennaDroop: -3, sparkleScale: 1.15 },
  confused: { scaleX: 1, scaleY: 1, yOffset: 0, tiltDeg: 5, antennaDroop: 2, sparkleScale: 0.95 },
  relieved: { scaleX: 1.02, scaleY: 0.98, yOffset: 1, tiltDeg: 0, antennaDroop: 2, sparkleScale: 1.05 },
  tired: { scaleX: 1.02, scaleY: 0.94, yOffset: 5, tiltDeg: -2, antennaDroop: 9, sparkleScale: 0.8 },
  unsure: { scaleX: 0.99, scaleY: 1, yOffset: 0, tiltDeg: 3.5, antennaDroop: 3, sparkleScale: 0.9 },
};
