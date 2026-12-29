"use client";

import type { ReactNode } from "react";

interface StatusShimmerProps {
  children: ReactNode;
  active?: boolean;
  className?: string;
}

export function StatusShimmer({
  children,
  active = true,
  className = "",
}: StatusShimmerProps) {
  return (
    <span
      className={`${active ? "reclaim-status-shimmer" : ""} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
