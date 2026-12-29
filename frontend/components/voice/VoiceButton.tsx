"use client";

interface VoiceButtonProps {
  isListening: boolean;
  disabled?: boolean;
  onStart: () => void;
  onStop: () => void;
  label: string;
}

export function VoiceButton({
  isListening,
  disabled = false,
  onStart,
  onStop,
  label,
}: VoiceButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={isListening ? onStop : onStart}
      aria-label={label}
      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border transition-colors ${
        isListening
          ? "border-[var(--accent-gold)] bg-[var(--accent-cobalt)] text-white"
          : "border-[var(--border)] text-[var(--text-primary)] hover:border-[var(--accent-cobalt)]"
      } disabled:opacity-50`}
    >
      {isListening ? (
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 fill-current">
          <rect x="3" y="3" width="10" height="10" rx="1.5" />
        </svg>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2">
          <rect x="9" y="2" width="6" height="11" rx="3" />
          <path d="M5 10v2a7 7 0 0 0 14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="22" />
        </svg>
      )}
    </button>
  );
}
