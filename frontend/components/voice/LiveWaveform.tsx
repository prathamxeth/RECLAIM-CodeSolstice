"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

interface LiveWaveformProps {
  analyserNode: AnalyserNode | null;
  isListening: boolean;
  className?: string;
}

export function LiveWaveform({
  analyserNode,
  isListening,
  className = "",
}: LiveWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced || !isListening || !analyserNode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isMobile = window.innerWidth < 768;
    const barCount = isMobile ? 28 : 48;
    const width = (canvas.width = canvas.offsetWidth || 240);
    const height = (canvas.height = canvas.offsetHeight || 36);
    const dataArray = new Uint8Array(analyserNode.frequencyBinCount);

    let rafId = 0;
    const render = () => {
      analyserNode.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, width, height);

      const gap = 2;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

      for (let i = 0; i < barCount; i += 1) {
        const idx = Math.floor((i / barCount) * dataArray.length);
        const value = dataArray[idx] / 255;
        const barHeight = Math.max(4, value * (height - 4));
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;

        ctx.fillStyle = value > 0.72 ? "#FFC94A" : "#2954D1";
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [analyserNode, isListening, reduced]);

  if (reduced) {
    return (
      <div className={`flex items-center gap-2 text-xs text-[var(--accent-cobalt)] ${className}`}>
        <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-cobalt)]" />
        <span>Listening</span>
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`h-9 w-full bg-transparent ${className}`}
    />
  );
}
