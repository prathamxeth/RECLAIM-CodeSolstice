"use client";

import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  SPARK_TIMINGS,
  type SparkActivity,
  type SparkMood,
} from "@/lib/sparkMotion";

interface SparkFaceProps {
  mood: SparkMood;
  activity: SparkActivity;
  reducedMotion?: boolean;
}

export function SparkFace({
  mood,
  activity,
  reducedMotion = false,
}: SparkFaceProps) {
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    if (reducedMotion) return;
    let timeoutId: ReturnType<typeof setTimeout>;
    const interval = setInterval(() => {
      setBlinking(true);
      timeoutId = setTimeout(() => setBlinking(false), SPARK_TIMINGS.blinkMs);
    }, mood === "tired" ? 4200 : 3100);
    return () => {
      clearInterval(interval);
      clearTimeout(timeoutId);
    };
  }, [mood, reducedMotion]);

  const eyeShiftX =
    activity === "listening"
      ? 2
      : activity === "thinking"
        ? -2
        : mood === "confused"
          ? 2
          : 0;
  const eyeShiftY =
    activity === "understanding"
      ? 1.5
      : activity === "thinking"
        ? -2
        : 0;

  const isClosedEyes =
    blinking || mood === "calm" || mood === "overwhelmed" || mood === "happy";
  const isHalfEyes = mood === "tired";
  const eyeRadiusY = isClosedEyes ? 1.2 : isHalfEyes ? 3 : mood === "anxious" ? 7 : 6;

  // Mouth path per mood
  let mouthPath = "M90 116 Q100 123 110 116"; // neutral/calm/hopeful
  if (mood === "happy" || activity === "celebrating") {
    mouthPath = "M88 114 Q100 127 112 114";
  } else if (mood === "sad" || mood === "overwhelmed") {
    mouthPath = "M90 121 Q100 114 110 121";
  } else if (mood === "anxious" || mood === "unsure" || mood === "confused") {
    mouthPath = "M92 118 Q100 118 108 117";
  } else if (mood === "frustrated") {
    mouthPath = "M90 119 L110 119";
  } else if (mood === "relieved") {
    mouthPath = "M90 115 Q100 122 110 115";
  }

  return (
    <motion.g
      animate={{ x: eyeShiftX, y: eyeShiftY }}
      transition={{ duration: SPARK_TIMINGS.expression, ease: SPARK_TIMINGS.ease }}
    >
      {/* Eyebrows for expressive moods */}
      {(mood === "sad" || mood === "anxious" || mood === "overwhelmed") && (
        <>
          <path d="M82 90 L91 87" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M118 90 L109 87" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {mood === "frustrated" && (
        <>
          <path d="M82 87 L92 92" stroke="#111827" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M118 87 L108 92" stroke="#111827" strokeWidth="2.6" strokeLinecap="round" />
        </>
      )}
      {mood === "confused" && (
        <>
          <path d="M82 87 L91 89" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M109 85 L118 87" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {/* Eyes */}
      <motion.ellipse
        cx={88}
        cy={101}
        rx={4}
        initial={{ ry: eyeRadiusY }}
        animate={{ ry: eyeRadiusY }}
        transition={{ duration: 0.12 }}
        fill="#111827"
      />
      <motion.ellipse
        cx={112}
        cy={101}
        rx={4}
        initial={{ ry: eyeRadiusY }}
        animate={{ ry: eyeRadiusY }}
        transition={{ duration: 0.12 }}
        fill="#111827"
      />

      {/* Mouth */}
      <path
        d={mouthPath}
        stroke="#111827"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
      />
    </motion.g>
  );
}
