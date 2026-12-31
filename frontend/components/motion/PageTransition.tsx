"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";
import { useReducedMotion } from "motion/react";

export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reduced = Boolean(useReducedMotion());

  useEffect(() => {
    const el = containerRef.current;
    if (reduced || !el) return;

    gsap.killTweensOf(el);
    const tween = gsap.fromTo(
      el,
      { opacity: 0.92, y: 6 },
      {
        opacity: 1,
        y: 0,
        duration: 0.28,
        ease: "power2.out",
        clearProps: "all",
      }
    );

    return () => {
      tween.kill();
      gsap.set(el, { clearProps: "all" });
    };
  }, [pathname, reduced]);

  return (
    <div ref={containerRef} className="min-h-dvh w-full">
      {children}
    </div>
  );
}
