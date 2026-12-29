"use client";

import React from "react";
import { motion } from "motion/react";
import { SPARK_TIMINGS } from "@/lib/sparkMotion";

interface SparkAntennaProps {
  droop?: number;
  sparkleScale?: number;
  reducedMotion?: boolean;
}

export function SparkAntenna({
  droop = 0,
  sparkleScale = 1,
  reducedMotion = false,
}: SparkAntennaProps) {
  return (
    <motion.g
      animate={reducedMotion ? false : { rotate: droop, scale: sparkleScale }}
      transition={{ duration: SPARK_TIMINGS.antenna, ease: SPARK_TIMINGS.ease }}
      style={{ originX: "126px", originY: "62px" }}
    >
      {/* Curved elastic antenna with loop */}
      <path
        d="M126 62 C136 42, 154 34, 150 48 C147 56, 138 50, 146 38 C153 28, 162 28, 166 28"
        stroke="#171717"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
      />
      {/* Golden four-point sparkle */}
      <path
        d="M168 12 L172 23 L183 27 L172 31 L168 42 L164 31 L153 27 L164 23 Z"
        fill="#FFC94A"
        stroke="#171717"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </motion.g>
  );
}
