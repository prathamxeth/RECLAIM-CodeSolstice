export type VoiceState =
  | "idle"
  | "requesting_permission"
  | "listening"
  | "recorded"
  | "transcribing"
  | "reviewing"
  | "submitting"
  | "processing"
  | "speaking"
  | "paused"
  | "error"
  | "unavailable";

export interface TranscribeResponse {
  transcript: string;
  detected_language: string;
}

export interface SynthesizeRequest {
  text: string;
  language_code: string;
}
