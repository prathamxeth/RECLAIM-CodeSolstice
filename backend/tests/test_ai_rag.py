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


def test_gemini_provider_defaults_to_gemini_3_5_flash_lite(monkeypatch) -> None:
    import asyncio
    import httpx
    from app.ai.providers.gemini import generate_structured_plan

    requested_urls: list[str] = []

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url: str, headers: dict | None = None, json: dict | None = None):
            requested_urls.append(url)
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
                request=httpx.Request("POST", url),
            )

    monkeypatch.setenv("GEMINI_API_KEY", "secret-gemini-key-xyz")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    monkeypatch.setattr(httpx, "AsyncClient", _FakeAsyncClient)

    result = asyncio.run(
        generate_structured_plan(
            "I lost my phone",
            ["- [CEIR](https://ceir.sancharsaathi.gov.in/): Block IMEI."],
        )
    )
    assert requested_urls == [
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    ]
    assert result["title"] == "Lost Phone"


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


def test_follow_up_endpoint_with_mocked_gemini(monkeypatch) -> None:
    from fastapi.testclient import TestClient
    from app.ai_main import app

    async def fake_follow_up(situation: str, question: str, context_blocks: list[str]) -> dict:
        return {
            "answer": "File an FIR first, then block the IMEI on CEIR.",
            "cited_urls": [
                "https://ceir.sancharsaathi.gov.in/",
                "https://fabricated.example.com",
            ],
        }

    monkeypatch.setattr("app.api.ai_rag.generate_follow_up_answer", fake_follow_up)
    client = TestClient(app)
    res = client.post(
        "/follow-up",
        json={
            "situation": "I lost my phone",
            "question": "What do I do first for CEIR?",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert "CEIR" in body["answer"]
    assert len(body["sources"]) == 1
    assert body["sources"][0]["url"] == "https://ceir.sancharsaathi.gov.in/"
