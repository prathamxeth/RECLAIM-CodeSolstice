"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { transcribeAudio, VoiceServiceUnavailableError } from "@/lib/voiceApi";
import { VoiceButton } from "./VoiceButton";
import { LiveWaveform } from "./LiveWaveform";
import { VoiceTimer } from "./VoiceTimer";
import { TranscriptReview } from "./TranscriptReview";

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
      setInterimText("");
    };
  }, [recorder.state, locale]);

  const handleStopAndTranscribe = async () => {
    recorder.stopRecording();
  };

  const handleTranscribeBlob = async () => {
    if (!recorder.audioBlob) return;
    setTranscribing(true);
    recorder.setState("transcribing");
    try {
      const res = await transcribeAudio(recorder.audioBlob, speechLanguage);
      onChange(res.transcript);
      recorder.setState("reviewing");
    } catch (err) {
      if (err instanceof VoiceServiceUnavailableError) {
        recorder.setState("unavailable");
        recorder.setErrorMessage(messages.voice.unavailable);
      } else {
        recorder.setState("error");
        recorder.setErrorMessage(messages.voice.unavailable);
      }
    } finally {
      setTranscribing(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border)] p-4">
      {recorder.state === "listening" ? (
        <div className="flex items-center gap-3">
          <VoiceButton
            isListening
            onStart={recorder.startRecording}
            onStop={handleStopAndTranscribe}
            label={messages.voice.stopRecording}
          />
          <LiveWaveform
            analyserNode={recorder.analyserNode}
            isListening
            className="flex-1"
          />
          <VoiceTimer seconds={recorder.elapsedSeconds} maxSeconds={recorder.maxSeconds} />
          <button
            type="button"
            onClick={recorder.cancelRecording}
            className="min-h-[44px] px-2 text-xs text-[var(--text-secondary)]"
          >
            {messages.common.cancel}
          </button>
        </div>
      ) : recorder.state === "recorded" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-secondary)]">
            Recording ready ({recorder.elapsedSeconds}s)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={recorder.startRecording}
              className="min-h-[44px] rounded-md border border-[var(--border)] px-3 py-1.5 text-xs"
            >
              {messages.voice.recordAgain}
            </button>
            <button
              type="button"
              disabled={transcribing}
              onClick={handleTranscribeBlob}
              className="min-h-[44px] rounded-md bg-[var(--accent-cobalt)] px-4 py-1.5 text-xs font-medium text-white"
            >
              {messages.voice.reviewTranscript}
            </button>
          </div>
        </div>
      ) : recorder.state === "reviewing" ? (
        <TranscriptReview
          transcript={value}
          onChange={onChange}
          onRecordAgain={recorder.startRecording}
          onSubmit={() => onSubmit(value)}
          submitLabel={messages.common.submit}
          recordAgainLabel={messages.voice.recordAgain}
        />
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
            disabled={disabled}
            onStart={recorder.startRecording}
            onStop={recorder.stopRecording}
            label={messages.voice.startRecording}
          />
          <button
            type="button"
            disabled={disabled || !value.trim()}
            onClick={() => onSubmit(value)}
            className="min-h-[44px] shrink-0 rounded-full bg-[var(--primary)] px-5 py-2 text-xs font-medium text-white shadow-sm transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {messages.common.submit} →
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
