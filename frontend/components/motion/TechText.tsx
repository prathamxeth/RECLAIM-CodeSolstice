"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { gsap } from "gsap";
import { useReducedMotion } from "motion/react";

interface TechTextProps {
  text: string;
  className?: string;
}

function splitGraphemes(input: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(seg.segment(input), (s) => s.segment);
  }
  return Array.from(input);
}

export function TechText({ text, className = "" }: TechTextProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const reduced = Boolean(useReducedMotion());
  const graphemes = useMemo(() => splitGraphemes(text), [text]);

  useEffect(() => {
    if (reduced || !containerRef.current) return;
    const chars = containerRef.current.querySelectorAll("[data-tech-char]");
    if (!chars.length) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        chars,
        { opacity: 0.15, filter: "blur(3px)", y: 2 },
        {
          opacity: 1,
          filter: "blur(0px)",
          y: 0,
          duration: 0.38,
          stagger: { amount: 0.22 },
          ease: "power2.out",
          clearProps: "filter,transform",
        }
      );
    }, containerRef);

    return () => ctx.revert();
  }, [text, reduced]);

  if (reduced) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span ref={containerRef} className={`inline-block ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {graphemes.map((g, idx) => (
          <span key={`${idx}-${g}`} data-tech-char className="inline-block whitespace-pre">
            {g}
          </span>
        ))}
      </span>
    </span>
  );
}
