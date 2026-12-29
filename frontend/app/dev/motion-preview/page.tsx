"use client";

import { useEffect, useState } from "react";
import { notFound } from "next/navigation";
import { useTheme } from "@/components/ThemeProvider";
import { AnalysisPixelMatrix } from "@/components/AnalysisPixelMatrix";
import { SparkAvatar } from "@/components/spark/SparkAvatar";
import { StatusShimmer } from "@/components/motion/StatusShimmer";
import { StatusTransition, type RagStage } from "@/components/motion/StatusTransition";
import { AmbientParticles } from "@/components/motion/AmbientParticles";
import { EditorialReveal } from "@/components/motion/EditorialReveal";
import { ResponseReveal } from "@/components/motion/ResponseReveal";
import { RecoveryProgress } from "@/components/motion/RecoveryProgress";
import { CompletionSpark } from "@/components/motion/CompletionSpark";

const STAGES: RagStage[] = [
  "understanding",
  "retrieving",
  "grounding",
  "planning",
  "ready",
  "unavailable",
];

export default function MotionPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const { theme, toggleTheme } = useTheme();
  const [stage, setStage] = useState<RagStage>("understanding");
  const [autoPlay, setAutoPlay] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const [completed, setCompleted] = useState(1);
  const [sparkActive, setSparkActive] = useState(false);

  useEffect(() => {
    if (!autoPlay) return;
    const seq: RagStage[] = [
      "understanding",
      "retrieving",
      "grounding",
      "planning",
      "ready",
    ];
    let idx = -1;
    const id = setInterval(() => {
      idx += 1;
      if (idx >= seq.length) {
        setAutoPlay(false);
        clearInterval(id);
        return;
      }
      setStage(seq[idx]);
    }, 1200);
    return () => clearInterval(id);
  }, [autoPlay]);

  const toggleCheck = () => {
    setCompleted((prev) => {
      const next = prev >= 3 ? 0 : prev + 1;
      if (next > prev) {
        setSparkActive(true);
        setTimeout(() => setSparkActive(false), 550);
      }
      return next;
    });
  };

  const sparkMood =
    stage === "ready"
      ? "relieved"
      : stage === "unavailable"
      ? "anxious"
      : "calm";

  return (
    <main className="mx-auto max-w-4xl px-6 py-10 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest opacity-60">
            Dev-Only Motion Preview (Simulated SSE)
          </p>
          <EditorialReveal key={replayKey}>
            <h1 className="font-serif text-4xl">RECLAIM Signature Motion</h1>
          </EditorialReveal>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReplayKey((k) => k + 1)}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs"
          >
            Replay Headings
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs"
          >
            Theme: {theme}
          </button>
        </div>
      </header>

      <section className="space-y-4 rounded-xl border border-[var(--border)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">
            1. Full RAG Analysis Composition (Spark + 7×7 Matrix + Status + Particles)
          </h2>
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className="rounded-md border border-[var(--accent-cobalt)] px-3 py-1 text-xs font-medium"
          >
            {autoPlay ? "Stop Sequence" : "Auto-Play Sequence"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {STAGES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setAutoPlay(false);
                setStage(s);
              }}
              className={`rounded-md border px-3 py-1.5 text-xs ${
                stage === s ? "border-[var(--accent-cobalt)] font-semibold" : "opacity-70"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="relative flex min-h-56 flex-col items-center justify-center gap-4 overflow-hidden rounded-lg border border-[var(--border)] p-6">
          <AmbientParticles stage={stage} className="absolute inset-0 h-full w-full" />
          <div className="relative z-10 flex items-center gap-6">
            <SparkAvatar
              mood={sparkMood}
              activity={stage === "planning" ? "thinking" : "listening"}
              size={56}
            />
            <AnalysisPixelMatrix stage={stage} />
          </div>
          <div className="relative z-10 text-lg font-medium">
            <StatusShimmer active={stage !== "ready" && stage !== "unavailable"}>
              <StatusTransition stage={stage} />
            </StatusShimmer>
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-[var(--border)] p-6">
        <h2 className="text-sm font-medium">2. Checklist Completion, Progress &amp; Response Reveal</h2>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={toggleCheck}
            className="relative rounded-md border border-[var(--border)] px-4 py-2 text-sm"
          >
            Toggle Action ({completed}/3)
            <CompletionSpark active={sparkActive} />
          </button>
          <RecoveryProgress completed={completed} total={3} className="font-mono text-lg" />
        </div>
        <ResponseReveal key={`resp-${replayKey}`} delay={0.08}>
          <p className="text-sm opacity-80">
            Immediate urgent actions render without delay; supporting explanations reveal cleanly.
          </p>
        </ResponseReveal>
      </section>
    </main>
  );
}
