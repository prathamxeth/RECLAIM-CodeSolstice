"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { transcribeAudio, VoiceServiceUnavailableError } from "@/lib/voiceApi";
import { VoiceButton } from "./VoiceButton";
import { LiveWaveform } from "./LiveWaveform";
import { VoiceTimer } from "./VoiceTimer";

interface VoiceComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (text: string) => void;
  onListeningChange?: (listening: boolean) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function VoiceComposer({
  value,
  onChange,
  onSubmit,
  onListeningChange,
  placeholder,
  disabled = false,
}: VoiceComposerProps) {
  const { locale, speechLanguage, messages } = useLocale();
  const recorder = useVoiceRecorder();
  const [transcribing, setTranscribing] = useState(false);
  const [interimText, setInterimText] = useState("");

  useEffect(() => {
    onListeningChange?.(recorder.state === "listening");
  }, [recorder.state, onListeningChange]);

  useEffect(() => {
    if (recorder.state !== "listening") return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;
    if (!SpeechRec) return;

    const recognition = new SpeechRec() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
      onerror: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = locale === "hi" ? "hi-IN" : "en-US";
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = 0; i < event.results.length; i += 1) {
        if (!event.results[i].isFinal) {
          interim += event.results[i][0]?.transcript ?? "";
        }
      }
      setInterimText(interim.trim());
    };
    recognition.onerror = () => {};
    try {
      recognition.start();
    } catch {
      // ignore
    }
    return () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    };
  }, [recorder.state, locale]);

  // Use live interimText immediately if available; otherwise call Sarvam STT with a 6s timeout
  useEffect(() => {
    if (recorder.state !== "recorded" || !recorder.audioBlob) return;
    let cancelled = false;
    (async () => {
      if (interimText.trim()) {
        const next = value.trim()
          ? `${value.trim()} ${interimText.trim()}`
          : interimText.trim();
        onChange(next);
        setInterimText("");
        recorder.setState("idle");
        return;
      }

      setTranscribing(true);
      recorder.setState("transcribing");
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("STT timeout")), 6000)
        );
        const res = await Promise.race([
          transcribeAudio(recorder.audioBlob!, speechLanguage),
          timeoutPromise,
        ]);
        if (!cancelled && res.transcript.trim()) {
          const next = value.trim()
            ? `${value.trim()} ${res.transcript.trim()}`
            : res.transcript.trim();
          onChange(next);
        }
      } catch (err) {
        if (!cancelled && err instanceof VoiceServiceUnavailableError) {
          recorder.setErrorMessage(messages.voice.unavailable);
        }
      } finally {
        if (!cancelled) {
          setTranscribing(false);
          setInterimText("");
          recorder.setState("idle");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [recorder.state, recorder.audioBlob]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border)] p-4">
      {recorder.state === "listening" ? (
        <div className="flex items-center gap-3">
          <LiveWaveform
            analyserNode={recorder.analyserNode}
            isListening
            className="flex-1"
          />
          <VoiceTimer seconds={recorder.elapsedSeconds} maxSeconds={recorder.maxSeconds} />
          <button
            type="button"
            onClick={recorder.stopRecording}
            aria-label={locale === "hi" ? "रिकॉर्डिंग रोकें" : "Stop recording"}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--primary)] transition-colors hover:border-[var(--primary)]"
          >
            <span className="h-3.5 w-3.5 rounded-[2px] bg-current" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex items-end gap-2">
          <textarea
            data-composer="true"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder ?? messages.intake.placeholder}
            rows={2}
            disabled={disabled}
            className="w-full resize-none bg-transparent text-sm text-[var(--text-primary)] placeholder:italic focus:outline-none"
          />
          <VoiceButton
            isListening={false}
            disabled={disabled || transcribing}
            onStart={recorder.startRecording}
            onStop={recorder.stopRecording}
            label={messages.voice.startRecording}
          />
          <button
            type="button"
            disabled={disabled || transcribing || !value.trim()}
            onClick={() => onSubmit(value)}
            className="min-h-[44px] shrink-0 rounded-full bg-[var(--primary)] px-5 py-2 text-xs font-medium text-white shadow-sm transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {transcribing ? messages.voice.transcribing : `${messages.common.submit} →`}
          </button>
        </div>
      )}

      {interimText && (
        <p className="text-xs italic text-[var(--text-secondary)]" aria-live="polite">
          {interimText}
        </p>
      )}
      {recorder.errorMessage && (
        <p className="text-xs text-[var(--text-secondary)]" role="status">
          {recorder.errorMessage}
        </p>
      )}
    </div>
  );
}
