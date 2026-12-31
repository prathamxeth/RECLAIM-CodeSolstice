"use client";

import React, { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { useReducedMotion } from "motion/react";

export function AmbientStrands({ className = "" }: { className?: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const reduced = Boolean(useReducedMotion());

  useEffect(() => {
    if (reduced || !svgRef.current) return;
    const paths = svgRef.current.querySelectorAll("[data-strand]");
    if (!paths.length) return;

    const ctx = gsap.context(() => {
      gsap.to(paths, {
        y: 12,
        duration: 6,
        stagger: { each: 1.2, repeat: -1, yoyo: true },
        ease: "sine.inOut",
      });
    }, svgRef);

    return () => ctx.revert();
  }, [reduced]);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 800 320"
      aria-hidden="true"
      className={`pointer-events-none select-none opacity-25 dark:opacity-35 ${className}`}
    >
      <defs>
        <linearGradient id="strand-cobalt" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#2954D1" stopOpacity="0" />
          <stop offset="50%" stopColor="#2954D1" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#8AA8FF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="strand-gold" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFC94A" stopOpacity="0" />
          <stop offset="50%" stopColor="#FFC94A" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#8AA8FF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        data-strand
        d="M-40 160 C 180 70, 380 250, 840 140"
        fill="none"
        stroke="url(#strand-cobalt)"
        strokeWidth="2.5"
      />
      <path
        data-strand
        d="M-40 190 C 220 260, 460 80, 840 180"
        fill="none"
        stroke="url(#strand-gold)"
        strokeWidth="2"
      />
      <path
        data-strand
        d="M-40 130 C 260 40, 520 220, 840 110"
        fill="none"
        stroke="url(#strand-cobalt)"
        strokeWidth="1.5"
      />
    </svg>
  );
}
