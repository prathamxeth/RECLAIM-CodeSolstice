from app.ai.guardrails.validator import validate_citations
from app.ai.rag.chunker import load_curated_chunks
from app.ai.retrieval.hybrid import retrieve_relevant_chunks


def test_curated_knowledge_loads_all_scenarios() -> None:
    chunks = load_curated_chunks()
    scenarios = {c.scenario for c in chunks}
    assert {"lost-phone", "laptop-crash", "missed-train"}.issubset(scenarios)


def test_hybrid_retrieval_matches_queries() -> None:
    assert retrieve_relevant_chunks("I lost my phone and SIM")[0].scenario == "lost-phone"
    assert retrieve_relevant_chunks("My laptop crashed before deadline")[0].scenario == "laptop-crash"
    assert retrieve_relevant_chunks("I missed my IRCTC train")[0].scenario == "missed-train"


def test_citation_validator_strips_fabricated_urls() -> None:
    chunks = retrieve_relevant_chunks("lost phone")
    raw_plan = {
        "title": "Lost Phone",
        "summary": "Lock SIM and handset.",
        "actions": [
            {
                "title": "Block IMEI on CEIR",
                "explanation": "Use official portal.",
                "source_url": chunks[0].source_url,
            },
            {
                "title": "Fake step",
                "explanation": "Invented",
                "source_url": "https://fabricated.example.com",
            },
        ],
    }
    validated = validate_citations(raw_plan, chunks)
    assert len(validated["actions"][0]["sources"]) == 1
    assert validated["actions"][1]["sources"] == []


def test_analyze_endpoint_with_mocked_gemini_success(monkeypatch) -> None:
    from fastapi.testclient import TestClient
    from app.ai_main import app

    async def fake_generate(situation: str, context_blocks: list[str]) -> dict:
        return {
            "title": "Lost Phone Recovery",
            "summary": "Lock SIM and block IMEI.",
            "actions": [
                {
                    "title": "Block IMEI on CEIR",
                    "explanation": "Prevent handset misuse.",
                    "source_url": "https://ceir.sancharsaathi.gov.in/",
                }
            ],
        }

    monkeypatch.setattr("app.ai.rag.pipeline.generate_structured_plan", fake_generate)
    client = TestClient(app)
    res = client.post("/plan", json={"situation": "I lost my phone"})
    assert res.status_code == 200
    body = res.json()
    assert body["title"] == "Lost Phone Recovery"
    assert len(body["actions"]) == 1
    assert body["actions"][0]["sources"][0]["url"] == "https://ceir.sancharsaathi.gov.in/"


def test_analyze_endpoint_returns_503_on_provider_failure(monkeypatch) -> None:
    from fastapi.testclient import TestClient
    from app.ai_main import app

    async def failing_generate(situation: str, context_blocks: list[str]) -> dict:
        raise RuntimeError("GEMINI_API_KEY is not configured")

    monkeypatch.setattr("app.ai.rag.pipeline.generate_structured_plan", failing_generate)
    client = TestClient(app)
    res = client.post("/plan", json={"situation": "I lost my phone"})
    assert res.status_code == 503


def test_consolidated_gemini_provider_retries_429_and_validates_schema(
    monkeypatch,
) -> None:
    import asyncio
    import httpx
    from app.ai.providers.gemini import generate_structured_plan

    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        assert request.headers.get("x-goog-api-key") == "secret-gemini-key-xyz"
        assert "secret-gemini-key-xyz" not in str(request.url)
        if attempts == 1:
            return httpx.Response(429, json={"error": {"message": "Rate limited"}})
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": (
                                        '{"title": "Lost Phone", "summary": "Lock SIM first.", '
                                        '"actions": [{"title": "Block SIM", "explanation": "Call carrier.", '
                                        '"source_url": "https://ceir.sancharsaathi.gov.in/"}]}'
                                    )
                                }
                            ]
                        }
                    }
                ]
            },
        )

    monkeypatch.setenv("GEMINI_API_KEY", "secret-gemini-key-xyz")
    monkeypatch.setenv("API_MAX_RETRIES", "1")
    result = asyncio.run(
        generate_structured_plan(
            "I lost my phone",
            ["- [CEIR](https://ceir.sancharsaathi.gov.in/): Block IMEI."],
            transport=httpx.MockTransport(handler),
        )
    )
    assert attempts == 2
    assert result["title"] == "Lost Phone"
    assert result["actions"][0]["title"] == "Block SIM"


def test_consolidated_gemini_provider_rejects_malformed_schema(monkeypatch) -> None:
    import asyncio
    import httpx
    import pytest
    from app.ai.providers.gemini import generate_structured_plan
    from app.integrations.errors import ExternalServiceError

    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [{"text": '{"title": "Incomplete", "summary": "", "actions": []}'}]
                        }
                    }
                ]
            },
        )

    monkeypatch.setenv("GEMINI_API_KEY", "secret-gemini-key-xyz")
    monkeypatch.setenv("API_MAX_RETRIES", "0")
    with pytest.raises(ExternalServiceError):
        asyncio.run(
            generate_structured_plan(
                "I lost my phone",
                ["source"],
                transport=httpx.MockTransport(handler),
            )
        )


def test_plan_and_replan_adapters_accept_remote_http_ai_service_payload(
    monkeypatch,
) -> None:
    from fastapi.testclient import TestClient
    from app.ai_main import app

    async def fake_generate(situation: str, context_blocks: list[str]) -> dict:
        return {
            "title": "Laptop Crash Recovery",
            "summary": "Check cloud backups and notify instructor.",
            "actions": [
                {
                    "title": "Check cloud drive",
                    "explanation": "Inspect auto-saved drafts.",
                    "source_url": context_blocks[0].split("(")[1].split(")")[0],
                }
            ],
        }

    monkeypatch.setattr("app.ai.rag.pipeline.generate_structured_plan", fake_generate)
    client = TestClient(app)

    plan_res = client.post(
        "/plan",
        json={
            "situation": {
                "id": "sit-1",
                "title": "Laptop crashed",
                "description": "My laptop crashed before deadline",
                "category": "tech",
                "urgency": "high",
            },
            "context": {
                "available_resources": ["Phone"],
                "constraints": ["No charger"],
            },
            "additional_notes": "Due tonight",
        },
    )
    assert plan_res.status_code == 200
    plan_data = plan_res.json()
    assert plan_data["summary"] == "Check cloud backups and notify instructor."
    assert plan_data["actions"][0]["description"] == "Inspect auto-saved drafts."
    assert plan_data["actions"][0]["priority"] == "medium"
    assert plan_data["actions"][0]["position"] == 0

    replan_res = client.post(
        "/replan",
        json={
            "situation": {
                "id": "sit-1",
                "title": "Laptop crashed",
                "description": "My laptop crashed before deadline",
                "category": "tech",
                "urgency": "high",
            },
            "completed_actions": [{"title": "Checked phone", "priority": "high"}],
            "reason": "Found a friend's laptop",
            "new_constraints": ["1 hour left"],
        },
    )
    assert replan_res.status_code == 200
    replan_data = replan_res.json()
    assert replan_data["actions"][0]["description"] == "Inspect auto-saved drafts."
