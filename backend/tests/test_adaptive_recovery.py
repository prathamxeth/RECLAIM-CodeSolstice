import pytest

from app.ai.providers.gemini import generate_follow_up_answer, generate_structured_plan
from app.ai.rag.pipeline import converse_turn
from app.ai.retrieval.hybrid import retrieve_hybrid_chunks
from app.ai.retrieval.live_search import (
    LiveSearchConfig,
    LiveSearchEvidence,
    LiveSearchResult,
    _extract_tavily_evidences,
)


def test_tavily_extraction_prefers_official_authoritative_domains() -> None:
    data = {
        "results": [
            {
                "title": "Random Blog Guide",
                "url": "https://randomblog.example.com/guide",
                "content": "Blog advice.",
            },
            {
                "title": "Official Cybercrime Portal",
                "url": "https://cybercrime.gov.in/",
                "content": "Report cybercrime on the official portal.",
            },
            {
                "title": "NSUT Official Exam Notices",
                "url": "https://www.nsut.ac.in/examination",
                "content": "Official exam schedule.",
            },
        ]
    }
    evidences = _extract_tavily_evidences(data, max_results=3)
    assert [e.url for e in evidences] == [
        "https://cybercrime.gov.in/",
        "https://www.nsut.ac.in/examination",
        "https://randomblog.example.com/guide",
    ]


@pytest.mark.anyio
async def test_uncovered_category_prioritizes_live_evidence_over_incidental_curated() -> None:
    class MockProvider:
        async def search(self, query: str, *, max_results: int = 3, request_id=None):
            return LiveSearchResult(
                evidences=[
                    LiveSearchEvidence(
                        title="NSUT Official Exam Portal",
                        url="https://www.nsut.ac.in/examination",
                        snippet="Official examination notices.",
                        publisher="www.nsut.ac.in",
                        retrieved_at="2026-12-31T00:00:00Z",
                    )
                ],
                status="ok",
                requests_made=1,
            )

    cfg = LiveSearchConfig(enabled=True, provider="tavily", tavily_api_key="tvly-test")
    chunks, res = await retrieve_hybrid_chunks(
        "Where do I check NSUT examination notices?",
        category="scholarships_exams_applications",
        config=cfg,
        provider=MockProvider(),
    )
    assert res.status == "ok"
    assert chunks[0].id == "live-0"
    assert chunks[0].source_url == "https://www.nsut.ac.in/examination"


@pytest.mark.anyio
async def test_outcome_aware_converse_turn_suggests_alternative_and_clarifies(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fake_follow_up(**kwargs):
        return {"answer": "Call your bank helpline to freeze UPI.", "cited_urls": []}

    monkeypatch.setattr("app.ai.rag.pipeline.generate_follow_up_answer", fake_follow_up)
    res = await converse_turn(
        situation="Unauthorized UPI debit from my bank account.",
        latest_message="The payment app login failed and my card is blocked.",
        blocked_actions=["Use mobile banking app"],
    )
    assert res["category"] == "financial_banking"
    assert res["needs_replan"] is True
    assert res["suggested_next_action"] is not None
    assert res["clarification_question"] is not None


@pytest.mark.anyio
async def test_adaptive_prompts_include_complexity_and_no_guarantee_rules(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_payloads: list[dict] = []

    async def fake_post(url, api_key, payload, model, request_id=None):
        captured_payloads.append(payload)
        return {"title": "Plan", "summary": "Summary", "actions": [], "answer": "Answer", "cited_urls": []}

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr("app.ai.providers.gemini._post_gemini_with_retry", fake_post)

    await generate_structured_plan("Lost phone and missed exam", ["- [Doc](https://a.gov.in): steps"])
    await generate_follow_up_answer("Lost phone", "What next?", ["- [Doc](https://a.gov.in): steps"])

    plan_prompt = captured_payloads[0]["contents"][0]["parts"][0]["text"]
    followup_prompt = captured_payloads[1]["contents"][0]["parts"][0]["text"]
    assert "3-4" in plan_prompt and "5-7" in plan_prompt
    assert "Never promise guaranteed recovery" in plan_prompt
    assert "unsupported recovery guarantees" in followup_prompt


def test_replan_adapter_forwards_outcome_context(monkeypatch: pytest.MonkeyPatch) -> None:
    from fastapi.testclient import TestClient
    from app.ai_main import app

    captured: dict = {}

    async def fake_analyze(payload):
        captured["situation"] = payload.situation
        return {"title": "Replanned", "summary": "Adapted", "actions": []}

    monkeypatch.setattr("app.api.ai_rag.analyze_once", fake_analyze)
    client = TestClient(app)
    res = client.post(
        "/replan",
        json={
            "situation": "Lost phone",
            "completed_actions": ["Block SIM"],
            "reason": "CEIR portal timed out",
            "new_constraints": "No desktop access",
        },
    )
    assert res.status_code == 200
    assert "CEIR portal timed out" in captured["situation"]
    assert "No desktop access" in captured["situation"]
    assert "Block SIM" in captured["situation"]


def test_low_relevance_official_domain_does_not_outrank_relevant_source() -> None:
    data = {
        "results": [
            {
                "title": "Irrelevant Gov Notice",
                "url": "https://unrelated.gov.in/tender",
                "content": "Road tender notice.",
                "score": 0.12,
            },
            {
                "title": "Relevant University Helpdesk",
                "url": "https://helpdesk.example.org/exam-form",
                "content": "Exam form correction steps.",
                "score": 0.92,
            },
        ]
    }
    evidences = _extract_tavily_evidences(data, max_results=2)
    assert evidences[0].url == "https://helpdesk.example.org/exam-form"
    assert evidences[1].url == "https://unrelated.gov.in/tender"
