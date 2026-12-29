import asyncio
import logging

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.services.voice_service import (
    VoiceSynthesisResult,
    VoiceTranscriptionResult,
    get_voice_provider,
    reset_voice_rate_limiter,
)


@pytest.fixture(autouse=True)
def _reset_limiter(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SARVAM_API_KEY", "")
    get_settings.cache_clear()
    reset_voice_rate_limiter()
    yield
    reset_voice_rate_limiter()
    app.dependency_overrides.pop(get_voice_provider, None)
    get_settings.cache_clear()


def _register_headers(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"name": "Voice User", "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_voice_routes_require_bearer_auth(client: TestClient) -> None:
    transcribe_res = client.post(
        "/api/v1/voice/transcribe",
        files={"audio": ("note.wav", b"RIFFdemo", "audio/wav")},
    )
    assert transcribe_res.status_code == 401

    synthesize_res = client.post(
        "/api/v1/voice/synthesize",
        json={"text": "Take one deep breath.", "language_code": "en-IN"},
    )
    assert synthesize_res.status_code == 401


def test_voice_unconfigured_provider_returns_503(client: TestClient) -> None:
    headers = _register_headers(client, "voice503@reclaim.app")

    t_res = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("sample.wav", b"RIFF\x00\x00\x00\x00WAVE", "audio/wav")},
        data={"language_code": "auto", "transcription_mode": "transcribe"},
    )
    assert t_res.status_code == 503
    assert t_res.json()["detail"]["code"] == "voice_provider_unavailable"

    s_res = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": "Namaste, step one complete.", "language_code": "hi-IN"},
    )
    assert s_res.status_code == 503
    assert s_res.json()["detail"]["code"] == "voice_provider_unavailable"


def test_voice_validation_rejects_bad_format_empty_size_and_duration(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = _register_headers(client, "voiceval@reclaim.app")

    # Unsupported MIME type / extension
    bad_mime = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("script.txt", b"not-audio", "text/plain")},
    )
    assert bad_mime.status_code == 415
    assert bad_mime.json()["detail"]["code"] == "unsupported_audio_format"

    # Empty audio payload
    empty_audio = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("empty.wav", b"", "audio/wav")},
    )
    assert empty_audio.status_code == 400
    assert empty_audio.json()["detail"]["code"] == "empty_audio_file"

    # Oversized upload
    monkeypatch.setenv("VOICE_MAX_UPLOAD_BYTES", "16")
    get_settings.cache_clear()
    too_large = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("big.wav", b"0" * 32, "audio/wav")},
    )
    assert too_large.status_code == 413
    assert too_large.json()["detail"]["code"] == "audio_too_large"
    monkeypatch.delenv("VOICE_MAX_UPLOAD_BYTES")
    get_settings.cache_clear()

    # Duration limit exceeded (form field and header)
    monkeypatch.setenv("VOICE_MAX_DURATION_SECONDS", "60")
    get_settings.cache_clear()
    long_form = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("clip.wav", b"RIFFdemo", "audio/wav")},
        data={"duration_seconds": "95"},
    )
    assert long_form.status_code == 400
    assert long_form.json()["detail"]["code"] == "invalid_audio_duration"

    long_header = client.post(
        "/api/v1/voice/transcribe",
        headers={**headers, "X-Audio-Duration-Seconds": "120"},
        files={"audio": ("clip.wav", b"RIFFdemo", "audio/wav")},
    )
    assert long_header.status_code == 400
    assert long_header.json()["detail"]["code"] == "invalid_audio_duration"


def test_voice_rate_limit_enforced_per_user(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("VOICE_RATE_LIMIT_PER_MINUTE", "2")
    get_settings.cache_clear()
    headers = _register_headers(client, "voicerl@reclaim.app")

    class _FastMockProvider:
        async def transcribe(self, **kwargs) -> VoiceTranscriptionResult:
            return VoiceTranscriptionResult(transcript="ok", detected_language="en-IN")

        async def synthesize(self, **kwargs) -> VoiceSynthesisResult:
            return VoiceSynthesisResult(audio_bytes=b"ID3ok", content_type="audio/mpeg")

    app.dependency_overrides[get_voice_provider] = lambda: _FastMockProvider()

    for _ in range(2):
        res = client.post(
            "/api/v1/voice/transcribe",
            headers=headers,
            files={"audio": ("note.mp3", b"ID3audio", "audio/mpeg")},
        )
        assert res.status_code == 200

    blocked = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("note.mp3", b"ID3audio", "audio/mpeg")},
    )
    assert blocked.status_code == 429
    assert blocked.json()["detail"]["code"] == "voice_rate_limit_exceeded"


def test_voice_timeout_returns_504(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("VOICE_TIMEOUT_SECONDS", "0.05")
    get_settings.cache_clear()
    headers = _register_headers(client, "voiceto@reclaim.app")

    class _SlowProvider:
        async def transcribe(self, **kwargs) -> VoiceTranscriptionResult:
            await asyncio.sleep(0.3)
            return VoiceTranscriptionResult(transcript="late", detected_language="en-IN")

        async def synthesize(self, **kwargs) -> VoiceSynthesisResult:
            await asyncio.sleep(0.3)
            return VoiceSynthesisResult(audio_bytes=b"late", content_type="audio/wav")

    app.dependency_overrides[get_voice_provider] = lambda: _SlowProvider()

    res = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("slow.wav", b"RIFFslow", "audio/wav")},
    )
    assert res.status_code == 504
    assert res.json()["detail"]["code"] == "voice_provider_timeout"


def test_voice_mock_provider_languages_modes_synthesis_and_no_log_leakage(
    client: TestClient,
    caplog: pytest.LogCaptureFixture,
) -> None:
    headers = _register_headers(client, "voicemock@reclaim.app")
    secret_transcript = "Mera phone metro mein kho gaya hai SENSITIVE_TOKEN_99"
    secret_tts_prompt = "Calm down step one SENSITIVE_TTS_88"
    secret_audio_marker = b"SECRET_AUDIO_BYTES_77"

    captured_calls: list[dict] = []

    class _StubSarvamProvider:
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
            captured_calls.append(
                {
                    "bytes_len": len(audio_bytes),
                    "filename": filename,
                    "content_type": content_type,
                    "language_code": language_code,
                    "transcription_mode": transcription_mode,
                }
            )
            detected = "hi-IN" if language_code in {"auto", "hi-IN", "hinglish"} else language_code
            return VoiceTranscriptionResult(
                transcript=secret_transcript,
                detected_language=detected,
            )

        async def synthesize(
            self,
            *,
            text: str,
            language_code: str,
            timeout_seconds: float,
        ) -> VoiceSynthesisResult:
            captured_calls.append({"tts_text": text, "language_code": language_code})
            return VoiceSynthesisResult(
                audio_bytes=b"ID3" + secret_audio_marker,
                content_type="audio/mpeg",
            )

    app.dependency_overrides[get_voice_provider] = lambda: _StubSarvamProvider()
    caplog.set_level(logging.INFO)

    for lang, mode, expected_lang in [
        ("hi-IN", "transcribe", "hi-IN"),
        ("en-IN", "translate", "en-IN"),
        ("auto", "transcribe", "hi-IN"),
        ("hinglish", "hinglish", "hi-IN"),
    ]:
        t_res = client.post(
            "/api/v1/voice/transcribe",
            headers=headers,
            files={"audio": ("voice.m4a", secret_audio_marker, "audio/m4a")},
            data={
                "language_code": lang,
                "transcription_mode": mode,
                "duration_seconds": "4.5",
            },
        )
        assert t_res.status_code == 200
        assert t_res.json() == {
            "transcript": secret_transcript,
            "detected_language": expected_lang,
        }

    s_res = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": secret_tts_prompt, "language_code": "hi-IN"},
    )
    assert s_res.status_code == 200
    assert s_res.headers["content-type"].startswith("audio/mpeg")
    assert s_res.content == b"ID3" + secret_audio_marker

    assert len(captured_calls) == 5
    log_text = caplog.text
    assert "SENSITIVE_TOKEN_99" not in log_text
    assert "SENSITIVE_TTS_88" not in log_text
    assert "SECRET_AUDIO_BYTES_77" not in log_text


def test_voice_endpoints_present_in_openapi(client: TestClient) -> None:
    schema = client.get("/openapi.json").json()
    assert "/api/v1/voice/transcribe" in schema["paths"]
    assert "/api/v1/voice/synthesize" in schema["paths"]
