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
