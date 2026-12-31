"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { synthesizeSpeech, VoiceServiceUnavailableError } from "@/lib/voiceApi";

export function useSpeechPlayback() {
  const [status, setStatus] = useState<"idle" | "loading" | "playing" | "paused" | "unavailable">("idle");
  const [speed, setSpeed] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setStatus("idle");
  }, []);

  useEffect(() => stop, [stop]);

  const play = useCallback(
    async (text: string, languageCode: string) => {
      stop();
      setStatus("loading");
      try {
        const blob = await synthesizeSpeech({ text, language_code: languageCode });
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        const audio = new Audio(url);
        audio.playbackRate = speed;
        audio.onended = () => setStatus("idle");
        audioRef.current = audio;
        await audio.play();
        setStatus("playing");
      } catch (err) {
        if (err instanceof VoiceServiceUnavailableError) {
          setStatus("unavailable");
        } else {
          setStatus("idle");
        }
      }
    },
    [speed, stop]
  );

  const pause = useCallback(() => {
    if (audioRef.current && status === "playing") {
      audioRef.current.pause();
      setStatus("paused");
    }
  }, [status]);

  const resume = useCallback(() => {
    if (audioRef.current && status === "paused") {
      audioRef.current.play().catch(() => {});
      setStatus("playing");
    }
  }, [status]);

  const updateSpeed = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  }, []);

  return { status, speed, play, pause, resume, stop, updateSpeed };
}
