"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

interface LiveWaveformProps {
  analyserNode: AnalyserNode | null;
  isListening: boolean;
  className?: string;
}

const LAYERS = [
  { fill: "rgba(41, 84, 209, 0.28)", stroke: "rgba(41, 84, 209, 0.65)", scale: 1.0, phaseOffset: 0 },
  { fill: "rgba(111, 143, 247, 0.26)", stroke: "rgba(111, 143, 247, 0.6)", scale: 0.82, phaseOffset: 1.1 },
  { fill: "rgba(165, 180, 252, 0.24)", stroke: "rgba(165, 180, 252, 0.55)", scale: 0.64, phaseOffset: 2.2 },
];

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
    const cssWidth = canvas.offsetWidth || 280;
    const cssHeight = canvas.offsetHeight || 52;
    canvas.width = cssWidth * dpr;
    canvas.height = cssHeight * dpr;
    ctx.scale(dpr, dpr);

    const timeData = new Uint8Array(analyserNode.fftSize);
    const pointCount = window.innerWidth < 768 ? 36 : 52;
    let rafId = 0;
    let smoothedAmp = 0;

    const render = () => {
      analyserNode.getByteTimeDomainData(timeData);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      let sumSq = 0;
      for (let i = 0; i < timeData.length; i += 1) {
        const norm = (timeData[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      smoothedAmp = smoothedAmp * 0.72 + Math.min(1, rms * 3.2) * 0.28;

      const midY = cssHeight / 2;
      const stepX = cssWidth / (pointCount - 1);

      for (const layer of LAYERS) {
        const topPoints: Array<{ x: number; y: number }> = [];
        const bottomPoints: Array<{ x: number; y: number }> = [];

        for (let i = 0; i < pointCount; i += 1) {
          const t = i / (pointCount - 1);
          const envelope = Math.sin(t * Math.PI);
          const sampleIdx = Math.floor(t * (timeData.length - 1));
          const sample = Math.abs((timeData[sampleIdx] - 128) / 128);
          const amp =
            (smoothedAmp * 0.6 + sample * 0.4) *
            (cssHeight * 0.44) *
            envelope *
            layer.scale;
          const x = i * stepX;
          const waveShape =
            0.55 +
            0.45 * Math.abs(Math.sin(t * Math.PI * 3 + layer.phaseOffset));
          const offset = amp * waveShape;
          topPoints.push({ x, y: midY - offset });
          bottomPoints.push({ x, y: midY + offset });
        }

        ctx.beginPath();
        ctx.moveTo(topPoints[0].x, topPoints[0].y);
        for (let i = 1; i < topPoints.length; i += 1) {
          const prev = topPoints[i - 1];
          const curr = topPoints[i];
          const xc = (prev.x + curr.x) / 2;
          const yc = (prev.y + curr.y) / 2;
          ctx.quadraticCurveTo(prev.x, prev.y, xc, yc);
        }
        ctx.lineTo(bottomPoints[bottomPoints.length - 1].x, bottomPoints[bottomPoints.length - 1].y);
        for (let i = bottomPoints.length - 2; i >= 0; i -= 1) {
          const next = bottomPoints[i + 1];
          const curr = bottomPoints[i];
          const xc = (next.x + curr.x) / 2;
          const yc = (next.y + curr.y) / 2;
          ctx.quadraticCurveTo(next.x, next.y, xc, yc);
        }
        ctx.closePath();

        ctx.fillStyle = layer.fill;
        ctx.fill();
        ctx.strokeStyle = layer.stroke;
        ctx.lineWidth = 1.25;
        ctx.stroke();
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
      className={`h-13 w-full bg-transparent ${className}`}
    />
  );
}
