"use client";

interface VoiceTimerProps {
  seconds: number;
  maxSeconds: number;
}

export function VoiceTimer({ seconds, maxSeconds }: VoiceTimerProps) {
  const format = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
      {format(seconds)} / {format(maxSeconds)}
    </span>
  );
}
