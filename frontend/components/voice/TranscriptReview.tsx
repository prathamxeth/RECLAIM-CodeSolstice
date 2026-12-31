"use client";

interface TranscriptReviewProps {
  transcript: string;
  onChange: (next: string) => void;
  onRecordAgain: () => void;
  onSubmit: () => void;
  submitting?: boolean;
  submitLabel: string;
  recordAgainLabel: string;
}

export function TranscriptReview({
  transcript,
  onChange,
  onRecordAgain,
  onSubmit,
  submitting = false,
  submitLabel,
  recordAgainLabel,
}: TranscriptReviewProps) {
  return (
    <div className="space-y-3">
      <textarea
        value={transcript}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        className="w-full resize-none rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-cobalt)] focus:outline-none"
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onRecordAgain}
          className="min-h-[44px] rounded-md border border-[var(--border)] px-3 py-2 text-xs text-[var(--text-secondary)]"
        >
          {recordAgainLabel}
        </button>
        <button
          type="button"
          disabled={submitting || !transcript.trim()}
          onClick={onSubmit}
          className="min-h-[44px] rounded-md bg-[var(--accent-cobalt)] px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
        >
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
