"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceState } from "@/lib/voiceTypes";

const MAX_RECORDING_SECONDS = 29; // 30s Sarvam synchronous limit minus 1s encoding margin
const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function getSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return PREFERRED_MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}

export function useVoiceRecorder() {
  const [state, setState] = useState<VoiceState>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const cleanupResources = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore stop errors on cleanup
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAnalyserNode(null);
  }, []);

  useEffect(() => cleanupResources, [cleanupResources]);

  const startRecording = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setState("error");
      setErrorMessage("Voice recording is not supported in this browser.");
      return;
    }

    setState("requesting_permission");
    setErrorMessage(null);
    setAudioBlob(null);
    setElapsedSeconds(0);
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        const ctx = new AudioContextCtor();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        setAnalyserNode(analyser);
      }

      const mimeType = getSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: mimeType ?? "audio/webm",
        });
        setAudioBlob(blob);
        setState("recorded");
        cleanupResources();
      };

      recorder.start(250);
      setState("listening");

      if (audioCtxRef.current && recorderRef.current) {
        const analyser = audioCtxRef.current.createAnalyser();
        analyser.fftSize = 128;
        const src = audioCtxRef.current.createMediaStreamSource(stream);
        src.connect(analyser);
        setAnalyserNode(analyser);

        const buf = new Uint8Array(analyser.fftSize);
        const startedAt = Date.now();
        let speechDetected = false;
        let lastSpeechAt = startedAt;
        let noiseFloor = 0.015;
        let stoppedBySilence = false;

        const checkSilence = () => {
          if (
            stoppedBySilence ||
            !recorderRef.current ||
            recorderRef.current.state !== "recording"
          ) {
            return;
          }
          analyser.getByteTimeDomainData(buf);
          let sumSq = 0;
          for (let i = 0; i < buf.length; i += 1) {
            const n = (buf[i] - 128) / 128;
            sumSq += n * n;
          }
          const rms = Math.sqrt(sumSq / buf.length);
          const now = Date.now();

          if (!speechDetected && rms < 0.04) {
            noiseFloor = noiseFloor * 0.95 + rms * 0.05;
          }
          const threshold = Math.max(0.03, noiseFloor * 2.4);

          if (rms > threshold) {
            speechDetected = true;
            lastSpeechAt = now;
          } else if (
            (speechDetected && now - lastSpeechAt >= 3000) ||
            (!speechDetected && now - startedAt >= 10000)
          ) {
            stoppedBySilence = true;
            recorderRef.current.stop();
            return;
          }
          requestAnimationFrame(checkSilence);
        };
        requestAnimationFrame(checkSilence);
      }

      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => {
          if (prev + 1 >= MAX_RECORDING_SECONDS) {
            if (recorderRef.current && recorderRef.current.state === "recording") {
              recorderRef.current.stop();
            }
            return MAX_RECORDING_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      cleanupResources();
      setState("error");
      setErrorMessage(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission was denied. You can type your situation instead."
          : "Unable to access microphone."
      );
    }
  }, [cleanupResources]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state === "recording") {
      recorderRef.current.stop();
    }
  }, []);

  const cancelRecording = useCallback(() => {
    chunksRef.current = [];
    setAudioBlob(null);
    setElapsedSeconds(0);
    setErrorMessage(null);
    cleanupResources();
    setState("idle");
  }, [cleanupResources]);

  return {
    state,
    setState,
    elapsedSeconds,
    maxSeconds: MAX_RECORDING_SECONDS,
    audioBlob,
    errorMessage,
    setErrorMessage,
    analyserNode,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
