"use client";

import React, { useEffect, useId, useRef } from "react";
import { gsap } from "gsap";
import { useReducedMotion } from "motion/react";
import type { PixelMatrixStage } from "@/components/AnalysisPixelMatrix";

interface RAGThinkingIndicatorProps {
  stage: PixelMatrixStage;
  size?: number | string;
  className?: string;
}

export function RAGThinkingIndicator({
  stage,
  size = "clamp(72px, 14vw, 144px)",
  className = "",
}: RAGThinkingIndicatorProps) {
  const containerRef = useRef<SVGSVGElement | null>(null);
  const reduced = Boolean(useReducedMotion());
  const clipId = useId();

  useEffect(() => {
    if (reduced || !containerRef.current) return;

    const ctx = gsap.context(() => {
      const bands = containerRef.current!.querySelectorAll("[data-rag-band]");
      const particles = containerRef.current!.querySelectorAll("[data-rag-particle]");
      const scanners = containerRef.current!.querySelectorAll("[data-rag-scan]");
      const blocks = containerRef.current!.querySelectorAll("[data-rag-block]");
      const readyRing = containerRef.current!.querySelector("[data-rag-ready]");

      if (bands.length) {
        gsap.fromTo(
          bands,
          { opacity: 0.25 },
          {
            opacity: 1,
            duration: 0.7,
            stagger: { each: 0.15, repeat: -1, yoyo: true },
            ease: "sine.inOut",
          }
        );
      }

      if (particles.length) {
        gsap.fromTo(
          particles,
          { y: 28, opacity: 0.15 },
          {
            y: -28,
            opacity: 0.95,
            duration: 1.05,
            stagger: { each: 0.16, repeat: -1 },
            ease: "power1.inOut",
          }
        );
      }

      if (scanners.length) {
        gsap.fromTo(
          scanners,
          { x: -30, opacity: 0.2 },
          {
            x: 30,
            opacity: 1,
            duration: 0.95,
            stagger: { each: 0.18, repeat: -1, yoyo: true },
            ease: "sine.inOut",
          }
        );
      }

      if (blocks.length) {
        gsap.fromTo(
          blocks,
          { scaleY: 0.45, opacity: 0.4 },
          {
            scaleY: 1.15,
            opacity: 1,
            transformOrigin: "center center",
            duration: 0.65,
            stagger: { each: 0.14, repeat: -1, yoyo: true },
            ease: "power2.inOut",
          }
        );
      }

      if (readyRing) {
        gsap.fromTo(
          readyRing,
          { scale: 0.72, opacity: 0.3 },
          {
            scale: 1,
            opacity: 1,
            transformOrigin: "center center",
            duration: 0.55,
            ease: "back.out(1.6)",
          }
        );
      }
    }, containerRef);

    return () => ctx.revert();
  }, [stage, reduced]);

  return (
    <svg
      ref={containerRef}
      viewBox="0 0 120 120"
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`shrink-0 bg-transparent ${className}`}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="60" cy="60" r="54" />
        </clipPath>
        <linearGradient id={`${clipId}-grad`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2954D1" />
          <stop offset="65%" stopColor="#8AA8FF" />
          <stop offset="100%" stopColor="#FFC94A" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {stage === "understanding" && (
          <g fill="none" stroke={`url(#${clipId}-grad)`} strokeWidth="2.5">
            <ellipse data-rag-band cx="60" cy="60" rx="44" ry="18" />
            <ellipse data-rag-band cx="60" cy="60" rx="34" ry="30" />
            <ellipse data-rag-band cx="60" cy="60" rx="20" ry="44" />
          </g>
        )}

        {stage === "retrieving" && (
          <g>
            {[32, 48, 60, 72, 88].map((x, idx) => (
              <g key={x}>
                <line
                  x1={x}
                  y1="14"
                  x2={x}
                  y2="106"
                  stroke="#8AA8FF"
                  strokeOpacity="0.28"
                  strokeWidth="2"
                />
                <circle
                  data-rag-particle
                  cx={x}
                  cy="60"
                  r={idx % 2 === 0 ? 4 : 3}
                  fill={idx === 2 ? "#FFC94A" : "#2954D1"}
                />
              </g>
            ))}
          </g>
        )}

        {stage === "grounding" && (
          <g>
            {[34, 50, 66, 82].map((y, idx) => (
              <g key={y}>
                <line
                  x1="14"
                  y1={y}
                  x2="106"
                  y2={y}
                  stroke="#8AA8FF"
                  strokeOpacity="0.28"
                  strokeWidth="2"
                />
                <rect
                  data-rag-scan
                  x="42"
                  y={y - 3}
                  width="36"
                  height="6"
                  rx="3"
                  fill={idx % 2 === 0 ? "#2954D1" : "#FFC94A"}
                />
              </g>
            ))}
          </g>
        )}

        {stage === "planning" && (
          <g>
            {[32, 48, 64, 80].map((x, idx) => (
              <rect
                key={x}
                data-rag-block
                x={x}
                y="34"
                width="8"
                height="52"
                rx="4"
                fill={idx === 3 ? "#FFC94A" : "#2954D1"}
                fillOpacity={0.85}
              />
            ))}
          </g>
        )}

        {stage === "ready" && (
          <g data-rag-ready>
            <circle
              cx="60"
              cy="60"
              r="34"
              fill="none"
              stroke={`url(#${clipId}-grad)`}
              strokeWidth="3.5"
            />
            <path
              d="M46 60 L56 70 L76 48"
              fill="none"
              stroke="#2954D1"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
      </g>
    </svg>
  );
}
