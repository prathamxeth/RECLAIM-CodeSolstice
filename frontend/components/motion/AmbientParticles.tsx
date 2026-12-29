"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import type { RagStage } from "./StatusTransition";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  kind: "dot" | "gold" | "star" | "cross";
}

interface AmbientParticlesProps {
  stage: RagStage;
  className?: string;
}

export function AmbientParticles({ stage, className = "" }: AmbientParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isMobile = window.innerWidth < 768;
    const count = isMobile ? 14 : 28;
    const width = (canvas.width = canvas.offsetWidth || 260);
    const height = (canvas.height = canvas.offsetHeight || 160);

    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.45,
      size: 1 + Math.random() * 2,
      alpha: 0.08 + Math.random() * 0.12,
      kind: i % 7 === 0 ? "gold" : i % 5 === 0 ? "star" : i % 4 === 0 ? "cross" : "dot",
    }));

    let rafId = 0;
    const draw = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      ctx.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height / 2;

      for (const p of particles) {
        if (stage === "retrieving") {
          p.vx += (cx - p.x) * 0.0004;
          p.vy += (cy - p.y) * 0.0004;
        } else if (stage === "grounding" || stage === "planning") {
          p.vx *= 0.96;
          p.vy *= 0.96;
        } else if (stage === "ready") {
          p.vx += (p.x - cx) * 0.0006;
          p.vy += (p.y - cy) * 0.0006;
        } else if (stage === "unavailable") {
          p.vx *= 0.9;
          p.vy *= 0.9;
        }

        p.x = (p.x + p.vx + width) % width;
        p.y = (p.y + p.vy + height) % height;

        const isGold = p.kind === "gold" || (stage === "grounding" && p.kind === "star");
        ctx.fillStyle = isGold
          ? `rgba(255, 201, 74, ${p.alpha})`
          : `rgba(82, 117, 240, ${p.alpha})`;

        if (p.kind === "cross") {
          ctx.fillRect(p.x - p.size, p.y - 0.5, p.size * 2, 1);
          ctx.fillRect(p.x - 0.5, p.y - p.size, 1, p.size * 2);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [stage, reduced]);

  if (reduced) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
    />
  );
}
