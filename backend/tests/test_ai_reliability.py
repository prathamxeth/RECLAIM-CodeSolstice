import httpx
import pytest
from app.ai.providers.gemini import GeminiProviderError, generate_structured_plan


class _MockResponse:
    def __init__(self, status_code: int, json_data: dict | None = None, headers: dict | None = None):
        self.status_code = status_code
        self._json = json_data or {}
        self.headers = headers or {}

    def json(self) -> dict:
        return self._json


@pytest.mark.anyio
async def test_gemini_succeeds_first_attempt(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-secret-key")
    calls = {"count": 0}

    class MockClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            calls["count"] += 1
            return _MockResponse(
                200,
                {
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": '{"title":"T","summary":"S","actions":[{"title":"A","explanation":"E","source_url":"https://example.org"}]}'
                                    }
                                ]
                            }
                        }
                    ]
                },
            )

    monkeypatch.setattr(httpx, "AsyncClient", MockClient)
    res = await generate_structured_plan("lost phone", ["source1"], request_id="req-1")
    assert calls["count"] == 1
    assert res["title"] == "T"


@pytest.mark.anyio
async def test_gemini_retries_transient_503_then_succeeds(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-secret-key")
    calls = {"count": 0}

    class MockClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            calls["count"] += 1
            if calls["count"] == 1:
                return _MockResponse(503)
            return _MockResponse(
                200,
                {"candidates": [{"content": {"parts": [{"text": '{"title":"Recovered","summary":"S","actions":[]}'}]}}]},
            )

    monkeypatch.setattr(httpx, "AsyncClient", MockClient)
    res = await generate_structured_plan("lost phone", ["source1"], request_id="req-2")
    assert calls["count"] == 2
    assert res["title"] == "Recovered"


@pytest.mark.anyio
async def test_gemini_persistent_429_stops_after_max_2_retries(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-secret-key")
    calls = {"count": 0}

    class MockClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            calls["count"] += 1
            return _MockResponse(429, headers={"Retry-After": "0.05"})

    monkeypatch.setattr(httpx, "AsyncClient", MockClient)
    with pytest.raises(GeminiProviderError) as exc:
        await generate_structured_plan("lost phone", ["source1"], request_id="req-3")
    assert calls["count"] == 3
    assert exc.value.category == "rate_limit"


@pytest.mark.anyio
async def test_gemini_401_never_retries(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "bad-key")
    calls = {"count": 0}

    class MockClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            calls["count"] += 1
            return _MockResponse(401)

    monkeypatch.setattr(httpx, "AsyncClient", MockClient)
    with pytest.raises(GeminiProviderError) as exc:
        await generate_structured_plan("lost phone", ["source1"], request_id="req-4")
    assert calls["count"] == 1
    assert exc.value.category == "invalid_credentials"


@pytest.mark.anyio
async def test_gemini_malformed_json_raises_category(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-secret-key")

    class MockClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            return _MockResponse(
                200,
                {"candidates": [{"content": {"parts": [{"text": "not-json"}]}}]},
            )

    monkeypatch.setattr(httpx, "AsyncClient", MockClient)
    with pytest.raises(GeminiProviderError) as exc:
        await generate_structured_plan("lost phone", ["source1"], request_id="req-5")
    assert exc.value.category == "malformed_output"
