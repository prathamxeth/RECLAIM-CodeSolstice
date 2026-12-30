import pytest
from app.ai.rag.pipeline import converse_turn


@pytest.mark.anyio
async def test_converse_turn_uses_classifier_and_citations(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fake_follow_up(**kwargs):
        return {
            "answer": "Check Google Drive from your phone.",
            "cited_urls": [],
        }

    monkeypatch.setattr(
        "app.ai.rag.pipeline.generate_follow_up_answer", fake_follow_up
    )
    res = await converse_turn(
        situation="My laptop crashed before university submission.",
        latest_message="I only have my phone.",
        blocked_actions=["Restart laptop"],
    )
    assert res["category"] == "digital_device_recovery"
    assert res["needs_replan"] is True
    assert res["response"] == "Check Google Drive from your phone."
