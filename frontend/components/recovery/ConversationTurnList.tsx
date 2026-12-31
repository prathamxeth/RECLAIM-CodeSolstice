"use client";

import { ResponseReveal } from "@/components/motion/ResponseReveal";
import { VoicePlayback } from "@/components/voice/VoicePlayback";

export interface ConversationTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  acknowledgment?: string;
  clarificationQuestion?: string | null;
  citations?: Array<{
    title?: string;
    url?: string;
    excerpt?: string;
    provenance?: string;
  }>;
}

interface ConversationTurnListProps {
  turns: ConversationTurn[];
}

export function ConversationTurnList({ turns }: ConversationTurnListProps) {
  if (turns.length === 0) return null;

  return (
    <div className="space-y-4">
      {turns.map((turn) => (
        <ResponseReveal key={turn.id}>
          <article
            className={`rounded-xl border border-[var(--border)] p-4 text-sm ${
              turn.role === "user"
                ? "bg-transparent text-[var(--text-secondary)]"
                : "bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            {turn.acknowledgment && (
              <p className="mb-1.5 text-xs font-medium text-[var(--primary)]">
                {turn.acknowledgment}
              </p>
            )}
            <p className="leading-relaxed">{turn.content}</p>
            {turn.clarificationQuestion && (
              <p className="mt-2 text-xs italic text-[var(--text-secondary)]">
                {turn.clarificationQuestion}
              </p>
            )}
            {turn.citations && turn.citations.length > 0 && (
              <ul className="mt-2.5 space-y-1 text-xs text-[var(--text-secondary)]">
                {turn.citations.map((c, idx) => (
                  <li key={c.url ?? idx} className="flex flex-wrap items-center gap-1.5">
                    {c.provenance === "live_search" && (
                      <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">
                        Web
                      </span>
                    )}
                    {c.url && /^https?:\/\//i.test(c.url) ? (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block max-w-full [overflow-wrap:anywhere] underline underline-offset-2 hover:text-[var(--primary)]"
                      >
                        {c.title || c.url}
                      </a>
                    ) : (
                      <span>{c.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {turn.role === "assistant" && (
              <div className="mt-3">
                <VoicePlayback text={turn.content} />
              </div>
            )}
          </article>
        </ResponseReveal>
      ))}
    </div>
  );
}
