import type { SynthesizeRequest, TranscribeResponse } from "./voiceTypes";

export class VoiceServiceUnavailableError extends Error {
  constructor(message = "Voice service is currently unavailable.") {
    super(message);
    this.name = "VoiceServiceUnavailableError";
  }
}

export async function transcribeAudio(
  audioBlob: Blob,
  languageCode: string,
  signal?: AbortSignal
): Promise<TranscribeResponse> {
  const formData = new FormData();
  formData.append("audio", audioBlob, "recording.webm");
  formData.append("language_code", languageCode);
  formData.append("transcription_mode", "bilingual");

  const res = await fetch("/api/voice/transcribe", {
    method: "POST",
    body: formData,
    signal,
  });

  if (res.status === 404 || res.status === 501 || res.status === 503) {
    throw new VoiceServiceUnavailableError();
  }
  if (!res.ok) {
    throw new Error(`Transcription failed (${res.status})`);
  }
  return (await res.json()) as TranscribeResponse;
}

export async function synthesizeSpeech(
  payload: SynthesizeRequest,
  signal?: AbortSignal
): Promise<Blob> {
  const res = await fetch("/api/voice/synthesize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (res.status === 404 || res.status === 501 || res.status === 503) {
    throw new VoiceServiceUnavailableError();
  }
  if (!res.ok) {
    throw new Error(`Speech synthesis failed (${res.status})`);
  }
  return await res.blob();
}
