"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { SparkAntenna } from "@/components/spark/SparkAntenna";
import { SparkBody } from "@/components/spark/SparkBody";
import { SparkFace } from "@/components/spark/SparkFace";
import {
  MOOD_SPECS,
  SPARK_TIMINGS,
  type SparkActivity,
  type SparkMood,
} from "@/lib/sparkMotion";

export interface SparkAvatarProps {
  mood?: SparkMood;
  activity?: SparkActivity;
  size?: number;
  intensity?: "gentle" | "standard";
  reducedMotion?: boolean;
  className?: string;
}

export function SparkAvatar({
  mood = "neutral",
  activity = "idle",
  size = 140,
  intensity = "gentle",
  reducedMotion: reducedProp,
  className = "",
}: SparkAvatarProps) {
  const systemReduced = useReducedMotion();
  const reducedMotion = reducedProp ?? systemReduced ?? false;
  const spec = MOOD_SPECS[mood];

  const activityY =
    activity === "celebrating"
      ? -6
      : activity === "understanding"
        ? 2
        : 0;
  const activityTilt =
    activity === "listening"
      ? 3
      : activity === "thinking"
        ? -3
        : 0;

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center rounded-full bg-[#E8EFFD] dark:bg-[#5275F0]/15 ${className}`}
      role="img"
      aria-label={`Spark companion feeling ${mood}, ${activity}`}
    >
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 200 200"
        animate={
          reducedMotion
            ? { scaleX: 1, scaleY: 1, y: 0, rotate: 0 }
            : {
                scaleX: spec.scaleX,
                scaleY: spec.scaleY,
                y: [
                  spec.yOffset + activityY,
                  spec.yOffset + activityY - (intensity === "gentle" ? 3 : 5),
                  spec.yOffset + activityY,
                ],
                rotate: spec.tiltDeg + activityTilt,
              }
        }
        transition={
          reducedMotion
            ? { duration: 0 }
            : {
                y: {
                  duration: SPARK_TIMINGS.breathing,
                  repeat: Infinity,
                  ease: "easeInOut",
                },
                default: {
                  duration: SPARK_TIMINGS.body,
                  ease: SPARK_TIMINGS.ease,
                },
              }
        }
      >
        <SparkBody />
        <SparkAntenna
          droop={spec.antennaDroop}
          sparkleScale={spec.sparkleScale}
          reducedMotion={reducedMotion}
        />
        <SparkFace
          mood={mood}
          activity={activity}
          reducedMotion={reducedMotion}
        />
      </motion.svg>
    </div>
  );
}
