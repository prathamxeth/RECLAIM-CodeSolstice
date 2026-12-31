"""Sarvam AI REST adapter for Saaras v4 STT and Bulbul v4 Flash TTS."""

from __future__ import annotations

import base64
import binascii
import io
import logging
import re
from typing import Any
import wave

import httpx

logger = logging.getLogger(__name__)

SARVAM_STT_MAX_DURATION_SECONDS = 30
SARVAM_TTS_MAX_CHARS = 2500

_CODEC_MIME_TYPES: dict[str, str] = {
    "wav": "audio/wav",
    "mp3": "audio/mpeg",
    "aac": "audio/aac",
    "flac": "audio/flac",
    "opus": "audio/opus",
    "linear16": "audio/L16",
    "mulaw": "audio/basic",
    "alaw": "audio/basic",
}

_STT_MODE_MAP: dict[str, str] = {
    "transcribe": "transcribe",
    "translate": "translate",
    "verbatim": "verbatim",
    "translit": "translit",
    "codemix": "codemix",
    "hinglish": "codemix",
}

_STT_LANGUAGE_MAP: dict[str, str] = {
    "auto": "unknown",
    "hinglish": "unknown",
    "hi": "hi-IN",
    "hi-in": "hi-IN",
    "en": "en-IN",
    "en-in": "en-IN",
    "en-us": "en-IN",
}

_TTS_LANGUAGE_MAP: dict[str, str] = {
    "hi": "hi-IN",
    "hi-in": "hi-IN",
    "en": "en-IN",
    "en-in": "en-IN",
    "en-us": "en-IN",
    "hinglish": "hi-IN",
    "auto": "hi-IN",
}


class VoiceProviderRequestError(Exception):
    """Typed, sanitized upstream voice provider error."""

    def __init__(
        self,
        *,
        status_code: int,
        code: str,
        message: str,
        recoverable: bool = True,
        retry_after: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.recoverable = recoverable
        self.retry_after = retry_after


def _map_stt_language(language_code: str) -> str:
    lowered = language_code.strip().lower()
    if lowered in _STT_LANGUAGE_MAP:
        return _STT_LANGUAGE_MAP[lowered]
    if "-" in language_code:
        lang, region = language_code.split("-", 1)
        return f"{lang.lower()}-{region.upper()}"
    return lowered


def _map_tts_language(language_code: str) -> str:
    lowered = language_code.strip().lower()
    if lowered in _TTS_LANGUAGE_MAP:
        return _TTS_LANGUAGE_MAP[lowered]
    if "-" in language_code:
        lang, region = language_code.split("-", 1)
        return f"{lang.lower()}-{region.upper()}"
    return "hi-IN"


def _split_tts_segments(text: str, max_chars: int = SARVAM_TTS_MAX_CHARS) -> list[str]:
    """Split long TTS text on sentence boundaries without exceeding max_chars."""
    cleaned = text.strip()
    if len(cleaned) <= max_chars:
        return [cleaned]

    sentences = [s.strip() for s in re.split(r"(?<=[.!?।])\s+", cleaned) if s.strip()]
    segments: list[str] = []
    current = ""
    for sentence in sentences:
        if len(sentence) > max_chars:
            raise VoiceProviderRequestError(
                status_code=422,
                code="text_too_long",
                message=f"Sentence exceeds Sarvam TTS {max_chars}-character limit.",
                recoverable=False,
            )
        candidate = f"{current} {sentence}".strip() if current else sentence
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                segments.append(current)
            current = sentence
    if current:
        segments.append(current)
    return segments


def _concat_wav_chunks(chunks: list[bytes]) -> bytes:
    """Concatenate compatible PCM WAV chunks into a single valid WAV byte buffer."""
    if len(chunks) == 1:
        return chunks[0]

    frames: list[bytes] = []
    params: wave._wave_params | None = None
    for chunk in chunks:
        try:
            with wave.open(io.BytesIO(chunk), "rb") as reader:
                chunk_params = reader.getparams()
                if params is None:
                    params = chunk_params
                elif (
                    chunk_params.nchannels != params.nchannels
                    or chunk_params.sampwidth != params.sampwidth
                    or chunk_params.framerate != params.framerate
                ):
                    raise VoiceProviderRequestError(
                        status_code=502,
                        code="invalid_audio_output",
                        message="Inconsistent audio parameters across synthesized segments.",
                        recoverable=True,
                    )
                frames.append(reader.readframes(reader.getnframes()))
        except (wave.Error, EOFError) as exc:
            raise VoiceProviderRequestError(
                status_code=502,
                code="invalid_audio_output",
                message="Voice provider returned invalid WAV audio data.",
                recoverable=True,
            ) from exc

    assert params is not None
    out = io.BytesIO()
    with wave.open(out, "wb") as writer:
        writer.setnchannels(params.nchannels)
        writer.setsampwidth(params.sampwidth)
        writer.setframerate(params.framerate)
        writer.writeframes(b"".join(frames))
    return out.getvalue()


def _map_sarvam_http_error(res: httpx.Response) -> VoiceProviderRequestError:
    """Convert Sarvam HTTP errors into safe typed VoiceProviderRequestError without leaking secrets."""
    code_str = ""
    message_str = ""
    try:
        payload = res.json()
        if isinstance(payload, dict):
            err = payload.get("error")
            if isinstance(err, dict):
                code_str = str(err.get("code") or "").lower()
                message_str = str(err.get("message") or "").lower()
            else:
                code_str = str(payload.get("code") or "").lower()
                message_str = str(payload.get("message") or payload.get("detail") or "").lower()
    except ValueError:
        pass

    logger.warning("Sarvam API returned HTTP %s code=%s", res.status_code, code_str or "unknown")

    if res.status_code == 402 or "credit" in message_str or "quota" in message_str or "insufficient" in message_str:
        return VoiceProviderRequestError(
            status_code=503,
            code="voice_provider_credits_exhausted",
            message="Voice provider credits are temporarily exhausted.",
            recoverable=False,
        )
    if res.status_code in {401, 403} or "invalid_api_key" in code_str:
        return VoiceProviderRequestError(
            status_code=502,
            code="voice_provider_auth_failed",
            message="Voice provider authentication failed.",
            recoverable=False,
        )
    if res.status_code == 429:
        retry_after = res.headers.get("Retry-After")
        return VoiceProviderRequestError(
            status_code=429,
            code="voice_provider_rate_limited",
            message="Voice provider rate limit reached. Please try again shortly.",
            recoverable=True,
            retry_after=retry_after if retry_after and retry_after.isdigit() else "60",
        )
    if res.status_code == 415 or "unsupported" in message_str and "format" in message_str:
        return VoiceProviderRequestError(
            status_code=415,
            code="unsupported_audio_format",
            message="Audio format is not supported by the voice provider.",
            recoverable=False,
        )
    if res.status_code in {400, 422}:
        if "duration" in message_str or "30 second" in message_str or "too long" in message_str:
            return VoiceProviderRequestError(
                status_code=400,
                code="invalid_audio_duration",
                message=f"Audio duration exceeds the {SARVAM_STT_MAX_DURATION_SECONDS}-second limit.",
                recoverable=False,
            )
        if "silence" in message_str or "no speech" in message_str or "empty" in message_str:
            return VoiceProviderRequestError(
                status_code=422,
                code="unusable_or_silent_audio",
                message="No clear speech was detected in the recording.",
                recoverable=True,
            )
        if "language" in message_str:
            return VoiceProviderRequestError(
                status_code=422,
                code="unsupported_language_code",
                message="Requested language is not supported by the voice provider.",
                recoverable=False,
            )
        return VoiceProviderRequestError(
            status_code=422,
            code="invalid_voice_request",
            message="Voice provider rejected the request parameters.",
            recoverable=False,
        )
    return VoiceProviderRequestError(
        status_code=503,
        code="voice_provider_unavailable",
        message="Voice provider is temporarily unavailable.",
        recoverable=True,
    )


class SarvamVoiceProvider:
    """Sarvam AI REST adapter implementing RECLAIM's VoiceProvider protocol."""

    def __init__(
        self,
        *,
        api_key: str,
        base_url: str = "https://api.sarvam.ai",
        stt_model: str = "saaras:v4",
        tts_model: str = "bulbul:v4-flash",
        tts_speaker: str = "shubh_enhi_ads",
        tts_codec: str = "wav",
        tts_sample_rate: int = 22050,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key.strip()
        self._base_url = base_url.rstrip("/")
        self._stt_model = stt_model
        self._tts_model = tts_model
        self._tts_speaker = tts_speaker
        self._tts_codec = tts_codec.lower()
        self._tts_sample_rate = tts_sample_rate
        self._transport = transport

    def _client(self, timeout_seconds: float) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            timeout=timeout_seconds,
            transport=self._transport,
        )

    async def transcribe(
        self,
        *,
        audio_bytes: bytes,
        filename: str,
        content_type: str,
        language_code: str,
        transcription_mode: str,
        timeout_seconds: float,
    ) -> Any:
        from app.services.voice_service import VoiceProviderTimeoutError, VoiceTranscriptionResult

        if not self._api_key:
            raise VoiceProviderRequestError(
                status_code=503,
                code="voice_provider_unavailable",
                message="Voice transcription provider is not configured.",
                recoverable=False,
            )

        sarvam_mode = _STT_MODE_MAP.get(transcription_mode.lower(), "transcribe")
        sarvam_lang = _map_stt_language(language_code)

        try:
            async with self._client(timeout_seconds) as client:
                res = await client.post(
                    f"{self._base_url}/speech-to-text",
                    headers={"api-subscription-key": self._api_key},
                    files={"file": (filename or "recording.webm", audio_bytes, content_type)},
                    data={
                        "model": self._stt_model,
                        "mode": sarvam_mode,
                        "language_code": sarvam_lang,
                    },
                )
        except httpx.TimeoutException as exc:
            raise VoiceProviderTimeoutError("Voice transcription request timed out.") from exc
        except httpx.RequestError as exc:
            logger.warning("Sarvam STT network failure: %s", type(exc).__name__)
            raise VoiceProviderRequestError(
                status_code=503,
                code="voice_provider_unavailable",
                message="Unable to reach voice transcription service.",
                recoverable=True,
            ) from exc

        if res.status_code >= 400:
            raise _map_sarvam_http_error(res)

        try:
            data = res.json()
        except ValueError as exc:
            raise VoiceProviderRequestError(
                status_code=502,
                code="invalid_provider_response",
                message="Voice provider returned an unreadable response.",
                recoverable=True,
            ) from exc

        if not isinstance(data, dict) or "transcript" not in data:
            raise VoiceProviderRequestError(
                status_code=502,
                code="invalid_provider_response",
                message="Voice provider returned an incomplete transcription payload.",
                recoverable=True,
            )

        transcript = str(data.get("transcript") or "").strip()
        if not transcript:
            raise VoiceProviderRequestError(
                status_code=422,
                code="unusable_or_silent_audio",
                message="No clear speech was detected in the recording.",
                recoverable=True,
            )

        detected_language = str(data.get("language_code") or sarvam_lang or "unknown").strip()
        return VoiceTranscriptionResult(
            transcript=transcript,
            detected_language=detected_language,
        )

    async def synthesize(
        self,
        *,
        text: str,
        language_code: str,
        timeout_seconds: float,
    ) -> Any:
        from app.services.voice_service import VoiceProviderTimeoutError, VoiceSynthesisResult

        if not self._api_key:
            raise VoiceProviderRequestError(
                status_code=503,
                code="voice_provider_unavailable",
                message="Voice synthesis provider is not configured.",
                recoverable=False,
            )

        target_lang = _map_tts_language(language_code)
        segments = _split_tts_segments(text, SARVAM_TTS_MAX_CHARS)
        if len(segments) > 1 and self._tts_codec != "wav":
            raise VoiceProviderRequestError(
                status_code=422,
                code="text_too_long",
                message=f"Text exceeds {SARVAM_TTS_MAX_CHARS}-character limit for {self._tts_codec} output.",
                recoverable=False,
            )

        audio_chunks: list[bytes] = []
        try:
            async with self._client(timeout_seconds) as client:
                for segment in segments:
                    res = await client.post(
                        f"{self._base_url}/text-to-speech",
                        headers={
                            "api-subscription-key": self._api_key,
                            "Content-Type": "application/json",
                        },
                        json={
                            "text": segment,
                            "language_code": target_lang,
                            "model": self._tts_model,
                            "speaker": self._tts_speaker,
                            "output_audio_codec": self._tts_codec,
                            "speech_sample_rate": self._tts_sample_rate,
                        },
                    )
                    if res.status_code >= 400:
                        raise _map_sarvam_http_error(res)

                    try:
                        data = res.json()
                    except ValueError as exc:
                        raise VoiceProviderRequestError(
                            status_code=502,
                            code="invalid_provider_response",
                            message="Voice provider returned an unreadable synthesis response.",
                            recoverable=True,
                        ) from exc

                    audios = data.get("audios") if isinstance(data, dict) else None
                    if not isinstance(audios, list) or not audios or not isinstance(audios[0], str):
                        raise VoiceProviderRequestError(
                            status_code=502,
                            code="invalid_audio_output",
                            message="Voice provider returned an empty audio payload.",
                            recoverable=True,
                        )
                    try:
                        decoded = base64.b64decode(audios[0], validate=True)
                    except (binascii.Error, ValueError) as exc:
                        raise VoiceProviderRequestError(
                            status_code=502,
                            code="invalid_audio_output",
                            message="Voice provider returned undecodable audio data.",
                            recoverable=True,
                        ) from exc

                    if not decoded:
                        raise VoiceProviderRequestError(
                            status_code=502,
                            code="invalid_audio_output",
                            message="Voice provider returned empty audio bytes.",
                            recoverable=True,
                        )
                    audio_chunks.append(decoded)
        except httpx.TimeoutException as exc:
            raise VoiceProviderTimeoutError("Voice synthesis request timed out.") from exc
        except httpx.RequestError as exc:
            logger.warning("Sarvam TTS network failure: %s", type(exc).__name__)
            raise VoiceProviderRequestError(
                status_code=503,
                code="voice_provider_unavailable",
                message="Unable to reach voice synthesis service.",
                recoverable=True,
            ) from exc

        combined = _concat_wav_chunks(audio_chunks) if len(audio_chunks) > 1 else audio_chunks[0]
        return VoiceSynthesisResult(
            audio_bytes=combined,
            content_type=_CODEC_MIME_TYPES.get(self._tts_codec, "audio/wav"),
        )
