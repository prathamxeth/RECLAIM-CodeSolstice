import type { ReactNode } from "react";

interface RetroWindowProps {
  title: string;
  accent?: "cream" | "cyan" | "yellow" | "pink";
  children: ReactNode;
  className?: string;
}

const ACCENT_HEADER_CLASSES: Record<
  NonNullable<RetroWindowProps["accent"]>,
  string
> = {
  cream: "bg-[#F5F1E6] text-[#111111]",
  cyan: "bg-[#00CFE5] text-[#111111]",
  yellow: "bg-[#FFDB00] text-[#111111]",
  pink: "bg-[#F92685] text-[#FFFFFF]",
};

export function RetroWindow({
  title,
  accent = "cream",
  children,
  className = "",
}: RetroWindowProps) {
  return (
    <section className={`neo-box bg-[#FFFDF8] ${className}`}>
      <div
        className={`flex items-center justify-between border-b-2 border-[#111111] px-3 py-2 ${ACCENT_HEADER_CLASSES[accent]}`}
      >
        <span className="font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold uppercase tracking-wider">
          {title}
        </span>
        <div
          className="flex items-center gap-1.5 font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold"
          aria-hidden="true"
        >
          <span className="inline-flex h-4 w-4 items-center justify-center border border-[#111111] bg-[#FFFDF8] text-[#111111]">
            -
          </span>
          <span className="inline-flex h-4 w-4 items-center justify-center border border-[#111111] bg-[#FFFDF8] text-[#111111]">
            □
          </span>
          <span className="inline-flex h-4 w-4 items-center justify-center border border-[#111111] bg-[#FFFDF8] text-[#111111]">
            ×
          </span>
        </div>
      </div>
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  );
}
