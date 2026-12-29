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
