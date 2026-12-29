"use client";

import { useState } from "react";
import { useSpeechPlayback } from "@/hooks/useSpeechPlayback";
import { useLocale } from "@/components/LocaleProvider";

interface VoicePlaybackProps {
  text: string;
}

export function VoicePlayback({ text }: VoicePlaybackProps) {
  const { speechLanguage, messages } = useLocale();
  const { status, speed, play, pause, resume, stop, updateSpeed } = useSpeechPlayback();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {status === "idle" || status === "unavailable" ? (
        <button
          type="button"
          onClick={() => play(text, speechLanguage)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--border)] px-2.5 py-1 text-[var(--text-secondary)] hover:border-[var(--accent-cobalt)]"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current">
            <path d="M4 3l9 5-9 5V3z" />
          </svg>
          <span>{messages.voice.listen}</span>
        </button>
      ) : status === "playing" ? (
        <button
          type="button"
          onClick={pause}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--accent-cobalt)] px-2.5 py-1"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current">
            <rect x="3" y="3" width="3.5" height="10" rx="0.5" />
            <rect x="9.5" y="3" width="3.5" height="10" rx="0.5" />
          </svg>
          <span>{messages.voice.pause}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={resume}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--accent-cobalt)] px-2.5 py-1"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current">
            <path d="M4 3l9 5-9 5V3z" />
          </svg>
          <span>{messages.voice.resume}</span>
        </button>
      )}

      {(status === "playing" || status === "paused") && (
        <>
          <button
            type="button"
            onClick={stop}
            aria-label={messages.voice.stop}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3 fill-current">
              <rect x="3" y="3" width="10" height="10" rx="1" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => play(text, speechLanguage)}
            aria-label={messages.voice.replay}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3 fill-none stroke-current" strokeWidth="1.75">
              <path d="M13 8a5 5 0 1 1-1.5-3.5" />
              <path d="M13 2.5v3h-3" />
            </svg>
          </button>
        </>
      )}

      <button
        type="button"
        onClick={() => updateSpeed(speed === 1 ? 1.25 : speed === 1.25 ? 1.5 : 1)}
        className="min-h-[36px] rounded-md border border-[var(--border)] px-2 py-1"
      >
        {speed}x
      </button>

      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 text-[var(--text-secondary)]"
      >
        <span>{copied ? "Copied" : messages.voice.copy}</span>
      </button>

      {status === "unavailable" && (
        <span className="text-[var(--text-secondary)]">
          Voice synthesis unavailable.
        </span>
      )}
    </div>
  );
}
