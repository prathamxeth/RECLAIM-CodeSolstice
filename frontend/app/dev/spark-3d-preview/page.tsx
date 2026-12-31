"use client";

import { useEffect, useState } from "react";
import { notFound } from "next/navigation";
import {
  SPARK_3D_STATES,
  Spark3D,
  type Spark3DState,
} from "@/components/spark/Spark3D";

export default function Spark3DPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const [activeState, setActiveState] = useState<Spark3DState>("welcome");
  const [darkStudio, setDarkStudio] = useState(false);
  const [paused, setPaused] = useState(false);
  const [playingSeq, setPlayingSeq] = useState(false);
  const [angle, setAngle] = useState(0);

  useEffect(() => {
    if (!playingSeq) return;
    const id = setInterval(() => {
      setActiveState((prev) => {
        const idx = SPARK_3D_STATES.indexOf(prev);
        return SPARK_3D_STATES[(idx + 1) % SPARK_3D_STATES.length];
      });
    }, 1800);
    return () => clearInterval(id);
  }, [playingSeq]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-8 px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-serif)] text-4xl text-[var(--text)]">
            Spark 3D — 8-State Interactive Showcase
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Milky frosted glass, crisp navy facial features, and 8 genuine 3D states.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPlayingSeq((p) => !p)}
            className="min-h-[44px] rounded-full bg-[var(--primary)] px-4 py-2 text-xs font-medium text-white"
          >
            {playingSeq ? "Stop Sequence" : "Play Full Sequence"}
          </button>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="min-h-[44px] rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium"
          >
            {paused ? "Resume Motion" : "Pause Motion"}
          </button>
          <button
            type="button"
            onClick={() => setDarkStudio((d) => !d)}
            className="min-h-[44px] rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium"
          >
            {darkStudio ? "Light Studio" : "Dark Studio"}
          </button>
          <button
            type="button"
            onClick={() => setAngle((a) => (a === 0 ? 0.42 : 0))}
            className="min-h-[44px] rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium"
          >
            {angle === 0 ? "3/4 Angle" : "Front Angle"}
          </button>
        </div>
      </div>

      {/* State selector */}
      <div className="flex flex-wrap gap-2">
        {SPARK_3D_STATES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setPlayingSeq(false);
              setActiveState(s);
            }}
            className={`min-h-[44px] rounded-full border px-4 py-2 text-xs font-medium capitalize ${
              activeState === s
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] text-[var(--text)]"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Active Stage */}
      <section
        className={`flex flex-col items-center justify-center rounded-3xl border p-8 transition-colors ${
          darkStudio
            ? "border-[#1E293B] bg-[#0B1020] text-[#F8FAFC]"
            : "border-[#E2E8F0] bg-[#F4F6FC] text-[#0F172A]"
        }`}
      >
        <Spark3D
          state={activeState}
          size={280}
          paused={paused}
          initialRotationY={angle}
        />
        <span className="mt-2 text-xs font-medium capitalize opacity-75">
          Active State: {activeState}
        </span>
      </section>

      {/* 8-State Contact Sheet */}
      <section
        className={`grid grid-cols-2 gap-4 rounded-3xl border p-6 sm:grid-cols-4 ${
          darkStudio
            ? "border-[#1E293B] bg-[#0B1020] text-[#F8FAFC]"
            : "border-[#E2E8F0] bg-[#F4F6FC] text-[#0F172A]"
        }`}
      >
        {SPARK_3D_STATES.map((s) => (
          <div key={s} className="flex flex-col items-center gap-1">
            <Spark3D state={s} size={150} paused={paused} />
            <span className="text-xs font-medium capitalize opacity-80">
              {s}
            </span>
          </div>
        ))}
      </section>
    </main>
  );
}
