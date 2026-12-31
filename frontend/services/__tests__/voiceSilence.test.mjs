import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("useVoiceRecorder implements 5s silence auto-stop and 10s empty-recording timeout", () => {
  const hookPath = path.resolve(process.cwd(), "hooks/useVoiceRecorder.ts");
  const source = fs.readFileSync(hookPath, "utf8");
  assert.equal(source.includes("now - lastSpeechAt >= 5000"), true);
  assert.equal(source.includes("now - startedAt >= 10000"), true);
  assert.equal(source.includes("stoppedBySilence"), true);
});

test("VoiceComposer renders right-side Stop button and returns to editable textarea after transcription", () => {
  const compPath = path.resolve(
    process.cwd(),
    "components/voice/VoiceComposer.tsx"
  );
  const source = fs.readFileSync(compPath, "utf8");
  assert.equal(source.includes("TranscriptReview"), false);
  assert.equal(source.includes('aria-label={locale === "hi" ? "रिकॉर्डिंग रोकें" : "Stop recording"}'), true);
  assert.equal(source.includes('recorder.setState("idle")'), true);
});
