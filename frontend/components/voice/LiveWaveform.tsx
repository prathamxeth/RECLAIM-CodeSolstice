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

    const dpr = window.devicePixelRatio || 1;
    const cssWidth = canvas.offsetWidth || 260;
    const cssHeight = canvas.offsetHeight || 40;
    canvas.width = cssWidth * dpr;
    canvas.height = cssHeight * dpr;
    ctx.scale(dpr, dpr);

    const dataArray = new Uint8Array(analyserNode.frequencyBinCount);
    const pointCount = window.innerWidth < 768 ? 36 : 56;

    let rafId = 0;
    let phase = 0;
    const render = () => {
      analyserNode.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      let sum = 0;
      for (let i = 0; i < dataArray.length; i += 1) {
        sum += dataArray[i];
      }
      const avgEnergy = Math.max(0.08, sum / (dataArray.length * 255));
      phase += 0.14;

      const grad = ctx.createLinearGradient(0, 0, cssWidth, 0);
      grad.addColorStop(0, "rgba(41, 84, 209, 0.35)");
      grad.addColorStop(0.5, "#2954D1");
      grad.addColorStop(0.85, "#FFC94A");
      grad.addColorStop(1, "rgba(255, 201, 74, 0.35)");

      const midY = cssHeight / 2;
      const stepX = cssWidth / (pointCount - 1);

      ctx.beginPath();
      for (let i = 0; i < pointCount; i += 1) {
        const t = i / (pointCount - 1);
        const envelope = Math.sin(t * Math.PI);
        const idx = Math.floor(t * (dataArray.length * 0.5));
        const freq = dataArray[idx] / 255;
        const amp = (freq * 0.65 + avgEnergy * 0.35) * (cssHeight * 0.42) * envelope;
        const y = midY + Math.sin(t * 10 + phase) * amp;
        const x = i * stepX;
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          const prevX = (i - 1) * stepX;
          const xc = (prevX + x) / 2;
          ctx.quadraticCurveTo(prevX, y, xc, y);
        }
      }

      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.25;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();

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
