import asyncio
import base64
import io
import logging
import wave

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.services.sarvam_voice import SarvamVoiceProvider, VoiceProviderRequestError
from app.services.voice_service import get_voice_provider, reset_voice_rate_limiter


def _make_wav_bytes(duration_samples: int = 800, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x01\x00" * duration_samples)
    return buf.getvalue()


@pytest.fixture(autouse=True)
def _isolated_voice_env(monkeypatch: pytest.MonkeyPatch):
    get_settings.cache_clear()
    reset_voice_rate_limiter()
    yield
    app.dependency_overrides.pop(get_voice_provider, None)
    reset_voice_rate_limiter()
    get_settings.cache_clear()


def _register_headers(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"name": "Voice Tester", "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_get_voice_provider_selects_sarvam_when_api_key_configured(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SARVAM_API_KEY", "sk_test_sarvam_secret_value")
    get_settings.cache_clear()
    provider = get_voice_provider()
    assert isinstance(provider, SarvamVoiceProvider)


def test_sarvam_stt_modes_languages_and_privacy(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    captured_requests: list[tuple[str, dict[str, str], bytes]] = []

    class _MockSTTTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            body = await request.aread()
            captured_requests.append((str(request.url), dict(request.headers), body))
            assert request.headers.get("api-subscription-key") == "sk_sarvam_private_123"
            assert "authorization" not in {k.lower() for k in request.headers}
            return httpx.Response(
                200,
                json={
                    "transcript": "Mera phone metro station par kho gaya hai",
                    "language_code": "hi-IN",
                },
            )

    provider = SarvamVoiceProvider(
        api_key="sk_sarvam_private_123",
        transport=_MockSTTTransport(),
    )
    app.dependency_overrides[get_voice_provider] = lambda: provider
    headers = _register_headers(client, "sarvam-stt@reclaim.app")

    with caplog.at_level(logging.INFO):
        res = client.post(
            "/api/v1/voice/transcribe",
            headers=headers,
            files={"audio": ("ios-note.m4a", b"ftypM4A\x00\x00\x00", "audio/mp4")},
            data={"language_code": "auto", "transcription_mode": "codemix"},
        )

    assert res.status_code == 200
    assert res.json() == {
        "transcript": "Mera phone metro station par kho gaya hai",
        "detected_language": "hi-IN",
    }
    assert len(captured_requests) == 1
    url, _, raw_body = captured_requests[0]
    assert url == "https://api.sarvam.ai/speech-to-text"
    assert b"saaras:v4" in raw_body
    assert b"codemix" in raw_body
    assert b"unknown" in raw_body
    assert b"ios-note.m4a" in raw_body
    assert "sk_sarvam_private_123" not in caplog.text
    assert "Mera phone metro station par kho gaya hai" not in caplog.text


def test_sarvam_stt_enforces_30_second_default_limit(client: TestClient) -> None:
    headers = _register_headers(client, "sarvam-30s@reclaim.app")
    res = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("long.webm", b"WEBM\x00\x01", "audio/webm")},
        data={"duration_seconds": "45"},
    )
    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "invalid_audio_duration"


def test_sarvam_tts_synthesis_and_sentence_segmentation(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    wav_segment = _make_wav_bytes(400)
    b64_wav = base64.b64encode(wav_segment).decode("ascii")
    calls: list[dict] = []

    class _MockTTSTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            import json as _json

            payload = _json.loads(await request.aread())
            calls.append(payload)
            assert request.headers.get("api-subscription-key") == "sk_sarvam_tts_secret"
            assert payload["model"] == "bulbul:v4-flash"
            return httpx.Response(200, json={"audios": [b64_wav]})

    provider = SarvamVoiceProvider(
        api_key="sk_sarvam_tts_secret",
        transport=_MockTTSTransport(),
    )
    app.dependency_overrides[get_voice_provider] = lambda: provider
    headers = _register_headers(client, "sarvam-tts@reclaim.app")

    res = client.post(
        "/api/v1/voice/synthesize",
        headers={**headers, "X-Request-ID": "tts-req-01"},
        json={"text": "नमस्ते। कृपया गहरी सांस लें।", "language_code": "hi-IN"},
    )
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("audio/wav")
    assert res.content.startswith(b"RIFF")
    assert len(calls) == 1
    assert calls[0]["language_code"] == "hi-IN"

    # Direct provider call > 2500 chars triggers sentence-aware segmentation & WAV concatenation
    long_text = ("Take one calm breath and check your surroundings. " * 60).strip()
    assert len(long_text) > 2500
    segmented = asyncio.run(
        provider.synthesize(text=long_text, language_code="en-IN", timeout_seconds=10.0)
    )
    assert segmented.content_type == "audio/wav"
    assert segmented.audio_bytes.startswith(b"RIFF")
    assert len(calls) == 3


@pytest.mark.parametrize(
    ("status_code", "payload", "expected_status", "expected_code"),
    [
        (403, {"error": {"code": "invalid_api_key_error", "message": "bad key"}}, 502, "voice_provider_auth_failed"),
        (402, {"error": {"code": "insufficient_credits", "message": "insufficient credits"}}, 503, "voice_provider_credits_exhausted"),
        (429, {"error": {"message": "rate limit"}}, 429, "voice_provider_rate_limited"),
        (415, {"error": {"message": "unsupported audio format"}}, 415, "unsupported_audio_format"),
        (200, {"transcript": "   ", "language_code": "en-IN"}, 422, "unusable_or_silent_audio"),
        (200, {"unexpected": "shape"}, 502, "invalid_provider_response"),
    ],
)
def test_sarvam_stt_error_mapping_never_leaks_credentials(
    client: TestClient,
    status_code: int,
    payload: dict,
    expected_status: int,
    expected_code: str,
) -> None:
    class _ErrorTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            return httpx.Response(status_code, json=payload)

    provider = SarvamVoiceProvider(
        api_key="sk_never_leak_this_key",
        transport=_ErrorTransport(),
    )
    app.dependency_overrides[get_voice_provider] = lambda: provider
    headers = _register_headers(client, f"err-{expected_code}@reclaim.app")

    res = client.post(
        "/api/v1/voice/transcribe",
        headers={**headers, "X-Request-ID": "err-req-123"},
        files={"audio": ("clip.webm", b"WEBM\x00\x01", "audio/webm")},
    )
    assert res.status_code == expected_status
    assert res.headers.get("X-Request-ID") == "err-req-123"
    body = res.json()
    assert body["detail"]["code"] == expected_code
    assert "sk_never_leak_this_key" not in res.text


def test_sarvam_timeout_network_bad_base64_and_cancellation() -> None:
    class _TimeoutTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            raise httpx.ReadTimeout("timed out", request=request)

    class _NetworkTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            raise httpx.ConnectError("dns failed", request=request)

    class _BadAudioTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            return httpx.Response(200, json={"audios": ["not-valid-base64!!!"]})

    class _CancelTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            raise asyncio.CancelledError()

    from app.services.voice_service import VoiceProviderTimeoutError

    with pytest.raises(VoiceProviderTimeoutError):
        asyncio.run(
            SarvamVoiceProvider(api_key="sk_t", transport=_TimeoutTransport()).transcribe(
                audio_bytes=b"123",
                filename="a.wav",
                content_type="audio/wav",
                language_code="en-IN",
                transcription_mode="transcribe",
                timeout_seconds=1.0,
            )
        )

    with pytest.raises(VoiceProviderRequestError) as net_exc:
        asyncio.run(
            SarvamVoiceProvider(api_key="sk_t", transport=_NetworkTransport()).synthesize(
                text="hello",
                language_code="en-IN",
                timeout_seconds=1.0,
            )
        )
    assert net_exc.value.status_code == 503

    with pytest.raises(VoiceProviderRequestError) as b64_exc:
        asyncio.run(
            SarvamVoiceProvider(api_key="sk_t", transport=_BadAudioTransport()).synthesize(
                text="hello",
                language_code="en-IN",
                timeout_seconds=1.0,
            )
        )
    assert b64_exc.value.code == "invalid_audio_output"

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(
            SarvamVoiceProvider(api_key="sk_t", transport=_CancelTransport()).transcribe(
                audio_bytes=b"123",
                filename="a.wav",
                content_type="audio/wav",
                language_code="en-IN",
                transcription_mode="transcribe",
                timeout_seconds=1.0,
            )
        )


def test_stt_probes_wav_duration_server_side_and_enforces_unprobed_bound(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    provider_called = False

    class _SentinelProvider:
        async def transcribe(self, **kwargs):
            nonlocal provider_called
            provider_called = True
            raise AssertionError("Provider should not be called when duration probe fails")

        async def synthesize(self, **kwargs):
            raise AssertionError("Unused")

    app.dependency_overrides[get_voice_provider] = lambda: _SentinelProvider()
    headers = _register_headers(client, "wavprobe@reclaim.app")

    # 31-second WAV at 100 Hz sample rate (small byte size, > 30s duration)
    wav_31s = _make_wav_bytes(duration_samples=3100, sample_rate=100)

    # Omitted duration_seconds -> probed server-side and rejected
    omitted_res = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("long.wav", wav_31s, "audio/wav")},
    )
    assert omitted_res.status_code == 400
    assert omitted_res.json()["detail"]["code"] == "invalid_audio_duration"
    assert not provider_called

    # Dishonest client metadata (5s) -> still rejected by server-side WAV probe
    spoofed_res = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("spoof.wav", wav_31s, "audio/wav")},
        data={"duration_seconds": "5"},
    )
    assert spoofed_res.status_code == 400
    assert spoofed_res.json()["detail"]["code"] == "invalid_audio_duration"
    assert not provider_called

    # Unprobed WebM exceeding safe byte bound when duration_seconds omitted
    monkeypatch.setenv("VOICE_MAX_DURATION_SECONDS", "1")
    get_settings.cache_clear()
    oversized_webm = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("clip.webm", b"\x1a\x45\xdf\xa3" + b"0" * 70_000, "audio/webm")},
    )
    assert oversized_webm.status_code == 400
    assert oversized_webm.json()["detail"]["code"] == "invalid_audio_duration"
    assert not provider_called


def test_http_tts_long_text_segmentation_and_limits(client: TestClient) -> None:
    wav_segment = _make_wav_bytes(200)
    b64_wav = base64.b64encode(wav_segment).decode("ascii")
    calls: list[str] = []

    class _MockTTSTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            import json as _json

            payload = _json.loads(await request.aread())
            calls.append(payload["text"])
            assert len(payload["text"]) <= 2500
            return httpx.Response(200, json={"audios": [b64_wav]})

    headers = _register_headers(client, "ttsseg@reclaim.app")

    # > 2500 chars across multiple sentences succeeds over HTTP
    app.dependency_overrides[get_voice_provider] = lambda: SarvamVoiceProvider(
        api_key="sk_tts_seg",
        transport=_MockTTSTransport(),
    )
    long_text = ("Take one calm breath and check your surroundings. " * 60).strip()
    assert 2500 < len(long_text) <= 10000
    ok_res = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": long_text, "language_code": "en-IN"},
    )
    assert ok_res.status_code == 200
    assert ok_res.headers["content-type"].startswith("audio/wav")
    assert ok_res.content.startswith(b"RIFF")
    assert len(calls) == 2

    # > 10000 chars rejected by request schema
    too_long_res = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": "A. " * 3500, "language_code": "en-IN"},
    )
    assert too_long_res.status_code == 422

    # Oversized single sentence (> 2500 chars without punctuation) -> typed 422 text_too_long
    single_sentence_res = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": "a" * 2600, "language_code": "en-IN"},
    )
    assert single_sentence_res.status_code == 422
    assert single_sentence_res.json()["detail"]["code"] == "text_too_long"

    # Multi-segment non-WAV codec -> typed 422 text_too_long
    app.dependency_overrides[get_voice_provider] = lambda: SarvamVoiceProvider(
        api_key="sk_tts_seg",
        tts_codec="mp3",
        transport=_MockTTSTransport(),
    )
    mp3_res = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": long_text, "language_code": "en-IN"},
    )
    assert mp3_res.status_code == 422
    assert mp3_res.json()["detail"]["code"] == "text_too_long"


def test_long_tts_uses_dedicated_timeout_while_short_tts_and_stt_keep_standard_timeout(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    recorded_timeouts: list[tuple[str, float]] = []

    class _TimeoutRecordingProvider:
        async def transcribe(self, **kwargs):
            recorded_timeouts.append(("stt", kwargs["timeout_seconds"]))
            from app.services.voice_service import VoiceTranscriptionResult

            return VoiceTranscriptionResult(transcript="ok", detected_language="en-IN")

        async def synthesize(self, **kwargs):
            recorded_timeouts.append(("tts", kwargs["timeout_seconds"]))
            from app.services.voice_service import VoiceSynthesisResult

            if str(kwargs.get("text", "")).startswith("slow-long"):
                await asyncio.sleep(0.2)
            return VoiceSynthesisResult(audio_bytes=_make_wav_bytes(100), content_type="audio/wav")

    app.dependency_overrides[get_voice_provider] = lambda: _TimeoutRecordingProvider()
    headers = _register_headers(client, "ttstimeout@reclaim.app")

    stt_res = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"audio": ("short.wav", _make_wav_bytes(400), "audio/wav")},
    )
    assert stt_res.status_code == 200

    short_tts = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": "Short guidance.", "language_code": "en-IN"},
    )
    assert short_tts.status_code == 200

    long_tts = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": ("Take one breath. " * 200).strip(), "language_code": "en-IN"},
    )
    assert long_tts.status_code == 200

    assert recorded_timeouts == [("stt", 30.0), ("tts", 30.0), ("tts", 90.0)]

    # Verify long TTS timeout returns 504 voice_provider_timeout when exceeded
    monkeypatch.setenv("VOICE_LONG_TTS_TIMEOUT_SECONDS", "0.05")
    get_settings.cache_clear()
    timeout_res = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": "slow-long " * 300, "language_code": "en-IN"},
    )
    assert timeout_res.status_code == 504
    assert timeout_res.json()["detail"]["code"] == "voice_provider_timeout"
