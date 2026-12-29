"""Voice provider interface, validation guardrails, and in-memory rate limiting.

Ayush can plug in the Sarvam STT/TTS adapter by implementing ``VoiceProvider``
and wiring ``get_voice_provider()`` (or overriding it in FastAPI dependencies).
Uploaded audio bytes are processed strictly in memory and never persisted to disk
or logged.
"""

import asyncio
from collections import defaultdict, deque
from dataclasses import dataclass
import io
import logging
from pathlib import Path
import threading
import time
from typing import Protocol
import uuid
import wave

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings

logger = logging.getLogger(__name__)

ALLOWED_AUDIO_MIME_TYPES: frozenset[str] = frozenset(
    {
        "audio/wav",
        "audio/mpeg",
        "audio/mp3",
        "audio/webm",
        "audio/ogg",
        "audio/mp4",
        "audio/m4a",
        "audio/x-m4a",
        "audio/aac",
        "audio/flac",
        "audio/x-wav",
        "video/webm",
        "video/mp4",
    }
)

ALLOWED_AUDIO_EXTENSIONS: frozenset[str] = frozenset(
    {".wav", ".mp3", ".mpeg", ".webm", ".ogg", ".mp4", ".m4a", ".aac", ".flac"}
)

ALLOWED_TRANSCRIPTION_MODES: frozenset[str] = frozenset(
    {"transcribe", "translate", "translit", "codemix", "hinglish", "verbatim"}
)

ALLOWED_LANGUAGE_CODES: frozenset[str] = frozenset(
    {
        "auto",
        "hi-in",
        "en-in",
        "en-us",
        "hinglish",
        "hi",
        "en",
        "bn-in",
        "ta-in",
        "te-in",
        "mr-in",
        "gu-in",
        "kn-in",
        "ml-in",
        "pa-in",
        "od-in",
    }
)


class VoiceProviderUnavailableError(Exception):
    """Raised when no voice STT/TTS provider is wired or upstream is unavailable."""


class VoiceProviderTimeoutError(Exception):
    """Raised when the upstream voice provider exceeds VOICE_TIMEOUT_SECONDS."""


@dataclass(frozen=True)
class VoiceTranscriptionResult:
    """Normalized transcription output returned by a VoiceProvider."""

    transcript: str
    detected_language: str


@dataclass(frozen=True)
class VoiceSynthesisResult:
    """Normalized audio synthesis output returned by a VoiceProvider."""

    audio_bytes: bytes
    content_type: str = "audio/wav"


class VoiceProvider(Protocol):
    """Abstract STT/TTS provider contract for Ayush's Sarvam adapter."""

    async def transcribe(
        self,
        *,
        audio_bytes: bytes,
        filename: str,
        content_type: str,
        language_code: str,
        transcription_mode: str,
        timeout_seconds: float,
    ) -> VoiceTranscriptionResult: ...

    async def synthesize(
        self,
        *,
        text: str,
        language_code: str,
        timeout_seconds: float,
    ) -> VoiceSynthesisResult: ...


class UnconfiguredVoiceProvider:
    """Default voice stub returning explicit 503 until Sarvam adapter is connected."""

    async def transcribe(
        self,
        *,
        audio_bytes: bytes,
        filename: str,
        content_type: str,
        language_code: str,
        transcription_mode: str,
        timeout_seconds: float,
    ) -> VoiceTranscriptionResult:
        raise VoiceProviderUnavailableError(
            "Voice transcription provider is not configured."
        )

    async def synthesize(
        self,
        *,
        text: str,
        language_code: str,
        timeout_seconds: float,
    ) -> VoiceSynthesisResult:
        raise VoiceProviderUnavailableError(
            "Voice synthesis provider is not configured."
        )


def get_voice_provider() -> VoiceProvider:
    """FastAPI dependency returning SarvamVoiceProvider when configured, else stub."""
    settings = get_settings()
    if settings.sarvam_api_key.strip():
        from app.services.sarvam_voice import SarvamVoiceProvider

        return SarvamVoiceProvider(
            api_key=settings.sarvam_api_key,
            base_url=settings.sarvam_base_url,
            stt_model=settings.sarvam_stt_model,
            tts_model=settings.sarvam_tts_model,
            tts_speaker=settings.sarvam_tts_speaker,
            tts_codec=settings.sarvam_tts_codec,
            tts_sample_rate=settings.sarvam_tts_sample_rate,
        )
    return UnconfiguredVoiceProvider()


class InMemoryVoiceRateLimiter:
    """Thread-safe per-user 60-second sliding-window rate limiter."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[uuid.UUID, deque[float]] = defaultdict(deque)

    def check_and_record(self, user_id: uuid.UUID, limit_per_minute: int) -> None:
        if limit_per_minute <= 0:
            return
        now = time.monotonic()
        cutoff = now - 60.0
        with self._lock:
            bucket = self._buckets[user_id]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit_per_minute:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={
                        "code": "voice_rate_limit_exceeded",
                        "message": "Voice request rate limit exceeded. Please try again shortly.",
                    },
                    headers={"Retry-After": "60"},
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


_rate_limiter = InMemoryVoiceRateLimiter()


def reset_voice_rate_limiter() -> None:
    """Clear in-memory rate-limit counters (intended for test isolation)."""
    _rate_limiter.reset()


def enforce_voice_rate_limit(user_id: uuid.UUID) -> None:
    """Enforce VOICE_RATE_LIMIT_PER_MINUTE for the authenticated user."""
    settings = get_settings()
    _rate_limiter.check_and_record(user_id, settings.voice_rate_limit_per_minute)


def validate_language_code(language_code: str) -> str:
    """Validate and normalize BCP-47 / Indian language codes."""
    cleaned = language_code.strip()
    if not cleaned or cleaned.lower() not in ALLOWED_LANGUAGE_CODES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "code": "unsupported_language_code",
                "message": "Unsupported language_code provided.",
            },
        )
    if cleaned.lower() in {"auto", "hinglish"}:
        return cleaned.lower()
    if "-" in cleaned:
        lang, region = cleaned.split("-", 1)
        return f"{lang.lower()}-{region.upper()}"
    return cleaned.lower()


def validate_transcription_mode(transcription_mode: str) -> str:
    """Validate and normalize transcription mode."""
    cleaned = transcription_mode.strip().lower()
    if cleaned not in ALLOWED_TRANSCRIPTION_MODES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "code": "unsupported_transcription_mode",
                "message": "Unsupported transcription_mode provided.",
            },
        )
    return cleaned


def validate_audio_duration(duration_seconds: float | None) -> None:
    """Validate optional duration metadata against VOICE_MAX_DURATION_SECONDS."""
    if duration_seconds is None:
        return
    settings = get_settings()
    if duration_seconds <= 0 or duration_seconds > settings.voice_max_duration_seconds:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "invalid_audio_duration",
                "message": (
                    f"Audio duration must be between 0 and "
                    f"{settings.voice_max_duration_seconds} seconds."
                ),
            },
        )


def probe_and_validate_audio_duration(
    *,
    audio_bytes: bytes,
    content_type: str,
    declared_duration: float | None,
) -> None:
    """Probe WAV duration server-side and enforce safe bounds for unprobed formats."""
    settings = get_settings()
    max_duration = settings.voice_max_duration_seconds

    is_wav = content_type in {"audio/wav", "audio/x-wav"} or (
        len(audio_bytes) >= 12 and audio_bytes[:4] == b"RIFF" and audio_bytes[8:12] == b"WAVE"
    )
    if is_wav:
        try:
            with wave.open(io.BytesIO(audio_bytes), "rb") as reader:
                framerate = reader.getframerate()
                nframes = reader.getnframes()
            if framerate > 0:
                actual_duration = nframes / float(framerate)
                if actual_duration <= 0 or actual_duration > max_duration:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail={
                            "code": "invalid_audio_duration",
                            "message": (
                                f"Audio duration must be between 0 and {max_duration} seconds."
                            ),
                        },
                    )
                return
        except (wave.Error, EOFError):
            # Minimal or non-standard WAV header; fall through to safe byte-bound policy.
            pass

    if declared_duration is None:
        # Explicit safe bound for compressed/unprobed formats (~512 kbps max ceiling).
        max_unprobed_bytes = max_duration * 64_000
        if len(audio_bytes) > max_unprobed_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "invalid_audio_duration",
                    "message": (
                        f"Unprobed audio upload exceeds safe size bound for "
                        f"{max_duration}-second limit."
                    ),
                },
            )


def validate_audio_metadata(upload: UploadFile) -> str:
    """Validate uploaded audio MIME type and extension."""
    raw_type = (upload.content_type or "").split(";", 1)[0].strip().lower()
    ext = Path(upload.filename or "").suffix.lower()

    mime_ok = raw_type in ALLOWED_AUDIO_MIME_TYPES
    ext_ok = ext in ALLOWED_AUDIO_EXTENSIONS

    if not mime_ok and not (raw_type in {"", "application/octet-stream"} and ext_ok):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail={
                "code": "unsupported_audio_format",
                "message": "Unsupported audio format.",
            },
        )
    if ext and not ext_ok:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail={
                "code": "unsupported_audio_format",
                "message": "Unsupported audio file extension.",
            },
        )
    return raw_type or "audio/wav"


async def read_audio_upload_in_memory(upload: UploadFile) -> bytes:
    """Read uploaded audio in memory with streaming size guard; never writes to disk."""
    settings = get_settings()
    max_bytes = settings.voice_max_upload_bytes
    buffer = bytearray()
    chunk_size = 64 * 1024

    try:
        while True:
            chunk = await upload.read(chunk_size)
            if not chunk:
                break
            buffer.extend(chunk)
            if len(buffer) > max_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    detail={
                        "code": "audio_too_large",
                        "message": f"Audio upload exceeds {max_bytes} byte limit.",
                    },
                )
    finally:
        await upload.close()

    if not buffer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "empty_audio_file",
                "message": "Uploaded audio file is empty.",
            },
        )
    return bytes(buffer)


async def transcribe_audio(
    *,
    user_id: uuid.UUID,
    upload: UploadFile,
    language_code: str,
    transcription_mode: str,
    duration_seconds: float | None,
    provider: VoiceProvider,
) -> VoiceTranscriptionResult:
    """Validate audio upload, enforce limits, and invoke STT provider safely."""
    enforce_voice_rate_limit(user_id)
    normalized_lang = validate_language_code(language_code)
    normalized_mode = validate_transcription_mode(transcription_mode)
    validate_audio_duration(duration_seconds)
    normalized_mime = validate_audio_metadata(upload)
    audio_bytes = await read_audio_upload_in_memory(upload)
    probe_and_validate_audio_duration(
        audio_bytes=audio_bytes,
        content_type=normalized_mime,
        declared_duration=duration_seconds,
    )

    settings = get_settings()
    logger.info(
        "Voice transcribe request user_id=%s bytes=%d lang=%s mode=%s",
        user_id,
        len(audio_bytes),
        normalized_lang,
        normalized_mode,
    )

    try:
        return await asyncio.wait_for(
            provider.transcribe(
                audio_bytes=audio_bytes,
                filename=Path(upload.filename or "audio.wav").name,
                content_type=normalized_mime,
                language_code=normalized_lang,
                transcription_mode=normalized_mode,
                timeout_seconds=settings.voice_timeout_seconds,
            ),
            timeout=settings.voice_timeout_seconds,
        )
    except asyncio.CancelledError:
        raise
    except TimeoutError as exc:
        logger.warning("Voice transcribe timeout user_id=%s", user_id)
        raise VoiceProviderTimeoutError("Voice transcription request timed out.") from exc


async def synthesize_speech(
    *,
    user_id: uuid.UUID,
    text: str,
    language_code: str,
    provider: VoiceProvider,
) -> VoiceSynthesisResult:
    """Validate synthesis parameters, enforce rate limit, and invoke TTS provider safely."""
    enforce_voice_rate_limit(user_id)
    normalized_lang = validate_language_code(language_code)
    cleaned_text = text.strip()
    if not cleaned_text:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "code": "empty_synthesis_text",
                "message": "Text to synthesize must not be blank.",
            },
        )

    settings = get_settings()
    effective_timeout = (
        settings.voice_long_tts_timeout_seconds
        if len(cleaned_text) > 2500
        else settings.voice_timeout_seconds
    )
    logger.info(
        "Voice synthesize request user_id=%s chars=%d lang=%s",
        user_id,
        len(cleaned_text),
        normalized_lang,
    )

    try:
        return await asyncio.wait_for(
            provider.synthesize(
                text=cleaned_text,
                language_code=normalized_lang,
                timeout_seconds=effective_timeout,
            ),
            timeout=effective_timeout,
        )
    except asyncio.CancelledError:
        raise
    except TimeoutError as exc:
        logger.warning("Voice synthesize timeout user_id=%s", user_id)
        raise VoiceProviderTimeoutError("Voice synthesis request timed out.") from exc
