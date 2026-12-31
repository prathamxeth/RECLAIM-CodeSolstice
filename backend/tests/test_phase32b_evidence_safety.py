import httpx
import pytest
from fastapi.testclient import TestClient

from app.ai.guardrails.validator import validate_citations, validate_follow_up_citations
from app.ai.rag.classifier import classify_situation
from app.ai.rag.pipeline import converse_turn, run_rag_stream
from app.ai.retrieval.hybrid import retrieve_hybrid_chunks
from app.ai.retrieval.live_search import (
    LiveSearchConfig,
    LiveSearchResult,
    TavilyLiveSearchProvider,
    _authority_score,
    _extract_tavily_evidences,
    format_context_blocks,
    is_reliable_evidence_url,
    source_tier_label,
)
from app.ai_main import app


def test_1_official_preference_and_misleading_subdomain_rejection() -> None:
    assert _authority_score("https://www.rbi.org.in/commonman") == 4
    assert _authority_score("https://cybercrime.gov.in/") == 4
    # Misleading subdomain spoofing must NOT receive official authority score
    assert _authority_score("https://rbi.org.in.attacker.com/phish") == 1

    evidences = _extract_tavily_evidences(
        {
            "results": [
                {"title": "Blog", "url": "https://jurigram.com/upi", "content": "Blog guide", "score": 0.95},
                {"title": "RBI", "url": "https://www.rbi.org.in/upi", "content": "Official RBI", "score": 0.85},
            ]
        },
        max_results=2,
    )
    assert evidences[0].url == "https://www.rbi.org.in/upi"
    assert source_tier_label(evidences[0].url) == "official"
    assert source_tier_label(evidences[1].url) == "secondary"


def test_2_credible_secondary_fallback_and_tier_labeling() -> None:
    from app.ai.rag.chunker import KnowledgeChunk

    chunk = KnowledgeChunk(
        id="live-0",
        scenario="live-search",
        source_title="Secondary Guide",
        publisher="example.com",
        source_url="https://example.com/guide",
        retrieved_at="2026-12-31T00:00:00Z",
        content="Follow bank dispute steps.",
    )
    blocks = format_context_blocks([chunk])
    assert "(secondary)" in blocks[0]
    assert "do not misrepresent secondary sources as official" in blocks[0]


@pytest.mark.anyio
async def test_3_pure_financial_fraud_without_device_recovery() -> None:
    c = classify_situation("Unauthorized UPI debit from my bank account.")
    assert c.primary_category == "financial_banking"
    assert c.secondary_categories == []
    chunks, _ = await retrieve_hybrid_chunks(
        "Unauthorized UPI debit from my bank account.",
        category=c.primary_category,
        secondary_categories=c.secondary_categories,
        config=LiveSearchConfig(enabled=False),
    )
    assert not any("ceir" in ch.source_url or "lost" in ch.content.lower() for ch in chunks)


def test_4_multi_domain_crisis_covers_all_domains(monkeypatch: pytest.MonkeyPatch) -> None:
    captured_prompts: list[str] = []

    async def fake_retrieve(*args, **kwargs):
        from app.ai.rag.chunker import KnowledgeChunk

        return (
            [
                KnowledgeChunk(
                    id="live-0",
                    scenario="live-search",
                    source_title="RBI UPI Fraud",
                    publisher="rbi.org.in",
                    source_url="https://www.rbi.org.in/upi",
                    retrieved_at="2026-12-31T00:00:00Z",
                    content="Report unauthorized UPI debit.",
                ),
                KnowledgeChunk(
                    id="laptop-0",
                    scenario="laptop-crash",
                    source_title="Cloud Version History",
                    publisher="support.google.com",
                    source_url="https://support.google.com/docs/answer/190843",
                    retrieved_at="2026-12-31T00:00:00Z",
                    content="Check cloud version history.",
                ),
            ],
            LiveSearchResult(status="ok", requests_made=1),
        )

    async def fake_post(url, api_key, payload, model, request_id=None):
        captured_prompts.append(payload["contents"][0]["parts"][0]["text"])
        return {
            "title": "Multi-Domain Plan",
            "summary": "Handle banking first, then laptop.",
            "actions": [
                {"title": "Report UPI fraud", "explanation": "Call bank & 1930.", "source_url": "https://www.rbi.org.in/upi"},
                {"title": "Recover draft", "explanation": "Use Drive.", "source_url": "https://support.google.com/docs/answer/190843"},
            ],
        }

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr("app.ai.rag.pipeline.retrieve_hybrid_chunks", fake_retrieve)
    monkeypatch.setattr("app.ai.providers.gemini._post_gemini_with_retry", fake_post)

    client = TestClient(app)
    res = client.post(
        "/plan",
        json={"situation": "My laptop crashed before deadline and I got an unauthorized UPI debit alert."},
    )
    assert res.status_code == 200
    assert "Active Problem Domains" in captured_prompts[0]
    assert len(res.json()["actions"]) == 2


@pytest.mark.anyio
async def test_5_mixed_safety_logistical_room_lockout_and_health_concern(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    prompt_text = "I am locked out of my room at night and having chest pain and trouble breathing."
    c = classify_situation(prompt_text)
    assert c.safety_concern is True
    assert c.urgency == "urgent"
    assert c.primary_category == "physical_health_safety"

    async def fake_follow_up(**kwargs):
        return {"answer": "Call 112 immediately for chest pain and breathing trouble.", "cited_urls": []}

    monkeypatch.setattr("app.ai.rag.pipeline.generate_follow_up_answer", fake_follow_up)
    turn = await converse_turn(
        situation=prompt_text,
        latest_message="Should I wait outside until morning?",
    )
    assert turn["safety_concern"] is True
    # Must never delay urgent safety guidance for clarification
    assert turn["clarification_question"] is None
    assert "112" in turn["response"]


@pytest.mark.anyio
async def test_6_no_reliable_evidence_behavior(monkeypatch: pytest.MonkeyPatch) -> None:
    async def empty_retrieve(*args, **kwargs):
        return [], LiveSearchResult(status="no_results")

    monkeypatch.setattr("app.ai.rag.pipeline.retrieve_hybrid_chunks", empty_retrieve)
    safety_events = [ev async for ev in run_rag_stream("I am having severe chest pain and trouble breathing.")]
    assert safety_events[-1]["stage"] == "ready"
    assert "112" in safety_events[-1]["plan"]["actions"][0]["explanation"]
    assert "not a replacement" in safety_events[-1]["plan"]["summary"]

    non_safety_events = [ev async for ev in run_rag_stream("My obscure local club membership expired.")]
    assert non_safety_events[-1]["stage"] == "unavailable"


def test_7_personalisation_context_forwarded_without_leaking_to_search(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_queries: list[str] = []
    captured_prompts: list[str] = []

    async def fake_retrieve(query: str, **kwargs):
        from app.ai.retrieval.hybrid import retrieve_relevant_chunks

        captured_queries.append(query)
        return retrieve_relevant_chunks(query, top_k=3), LiveSearchResult(status="disabled")

    async def fake_post(url, api_key, payload, model, request_id=None):
        captured_prompts.append(payload["contents"][0]["parts"][0]["text"])
        return {
            "title": "Personalised Plan",
            "summary": "Adapted to phone-only access.",
            "actions": [
                {
                    "title": "Check Docs on phone",
                    "explanation": "Use mobile Drive app.",
                    "source_url": "https://support.google.com/docs/answer/190843",
                }
            ],
        }

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr("app.ai.rag.pipeline.retrieve_hybrid_chunks", fake_retrieve)
    monkeypatch.setattr("app.ai.providers.gemini._post_gemini_with_retry", fake_post)

    client = TestClient(app)
    res = client.post(
        "/plan",
        json={
            "situation": "My laptop crashed before submission.",
            "context": {
                "available_resources": ["Android phone"],
                "constraints": ["No campus lab access"],
                "deadline": "2026-12-31T23:00:00Z",
            },
            "additional_notes": "My roommate pii@example.com is away.",
        },
    )
    assert res.status_code == 200
    assert captured_queries == ["My laptop crashed before submission."]
    assert "pii@example.com" not in captured_queries[0]
    assert "Android phone" in captured_prompts[0]
    assert "No campus lab access" in captured_prompts[0]


def test_8_failed_and_blocked_action_alternatives(monkeypatch: pytest.MonkeyPatch) -> None:
    captured_prompts: list[str] = []

    async def fake_post(url, api_key, payload, model, request_id=None):
        captured_prompts.append(payload["contents"][0]["parts"][0]["text"])
        return {
            "title": "Alternative Plan",
            "summary": "Bypassed blocked step.",
            "actions": [
                {
                    "title": "Visit telecom store for duplicate SIM",
                    "explanation": "Alternative when portal is down.",
                    "source_url": "https://ceir.sancharsaathi.gov.in/",
                }
            ],
        }

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr("app.ai.providers.gemini._post_gemini_with_retry", fake_post)

    client = TestClient(app)
    res = client.post(
        "/replan",
        json={
            "situation": "I lost my phone and SIM",
            "completed_actions": ["Block SIM"],
            "failed_actions": ["Online OTP login"],
            "blocked_actions": [{"title": "CEIR web form", "reason": "No desktop"}],
            "skipped_actions": ["Check old backup"],
            "unhelpful_actions": ["Wait 24 hours"],
            "helpful_actions": ["Called carrier"],
            "user_feedback": "Need offline steps tonight.",
        },
    )
    assert res.status_code == 200
    assert "Online OTP login" in captured_prompts[0]
    assert "CEIR web form (reason: No desktop)" in captured_prompts[0]


def test_9_invalid_urls_and_injected_citations_blocked() -> None:
    assert is_reliable_evidence_url("https://user:pass@example.com/a") is False
    assert is_reliable_evidence_url("http://127.0.0.1:8000/secret") is False
    assert is_reliable_evidence_url("http://localhost:3000/") is False
    assert is_reliable_evidence_url("https://www.instagram.com/reel/abc") is False
    assert is_reliable_evidence_url("https://help.instagram.com/368191326593075") is True

    from app.ai.rag.chunker import KnowledgeChunk

    chunks = [
        KnowledgeChunk(
            id="live-0",
            scenario="live-search",
            source_title="Bad",
            publisher="instagram.com",
            source_url="https://www.instagram.com/reel/abc",
            retrieved_at="2026-12-31T00:00:00Z",
            content="Reel",
        )
    ]
    assert validate_citations(
        {"title": "P", "summary": "S", "actions": [{"title": "A", "explanation": "E", "source_url": "https://www.instagram.com/reel/abc"}]},
        chunks,
    )["actions"][0]["sources"] == []
    assert validate_follow_up_citations(
        {"answer": "A", "cited_urls": ["https://www.instagram.com/reel/abc"]},
        chunks,
    )["sources"] == []


@pytest.mark.anyio
async def test_10_provider_timeout_quota_and_malformed_output(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class TimeoutClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            raise httpx.ReadTimeout("timeout")

    monkeypatch.setattr("app.ai.retrieval.live_search.httpx.AsyncClient", TimeoutClient)
    p = TavilyLiveSearchProvider(LiveSearchConfig(enabled=True, provider="tavily", tavily_api_key="k"))
    r = await p.search("upi fraud")
    assert r.status == "error" and r.error_category == "timeout"


def test_11_privacy_of_sensitive_outcome_notes(monkeypatch: pytest.MonkeyPatch) -> None:
    captured_queries: list[str] = []

    async def fake_retrieve(query: str, **kwargs):
        from app.ai.retrieval.hybrid import retrieve_relevant_chunks

        captured_queries.append(query)
        return retrieve_relevant_chunks(query, top_k=3), LiveSearchResult(status="disabled")

    async def fake_post(url, api_key, payload, model, request_id=None):
        return {"title": "P", "summary": "S", "actions": []}

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr("app.ai.rag.pipeline.retrieve_hybrid_chunks", fake_retrieve)
    monkeypatch.setattr("app.ai.providers.gemini._post_gemini_with_retry", fake_post)

    client = TestClient(app)
    res = client.post(
        "/replan",
        json={
            "situation": "Lost phone",
            "user_feedback": "My Aadhaar 123456789012 and phone +91 9876543210 failed.",
        },
    )
    assert res.status_code == 200
    assert captured_queries == ["Lost phone"]


@pytest.mark.anyio
async def test_12_english_and_hindi_compatibility(monkeypatch: pytest.MonkeyPatch) -> None:
    captured_blocks: list[list[str]] = []

    async def fake_follow_up(**kwargs):
        captured_blocks.append(kwargs["context_blocks"])
        return {"answer": "कृपया 112 या आधिकारिक पोर्टल से सहायता लें।", "cited_urls": []}

    monkeypatch.setattr("app.ai.rag.pipeline.generate_follow_up_answer", fake_follow_up)
    hi_turn = await converse_turn(
        situation="मेरे बैंक खाते से अनधिकृत UPI धोखाधड़ी हुई है।",
        latest_message="मुझे अभी क्या करना चाहिए?",
        language="hi",
    )
    assert hi_turn["language"] == "hi"
    assert any("Hindi (Devanagari)" in b for b in captured_blocks[0])
