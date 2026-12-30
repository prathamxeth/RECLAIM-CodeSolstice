import pytest
from app.ai.rag.pipeline import converse_turn


@pytest.mark.anyio
async def test_converse_turn_preserves_history_and_detects_replan(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured = {}

    async def fake_follow_up(**kwargs):
        captured.update(kwargs)
        return {"answer": "Use Google Account Recovery on your phone.", "cited_urls": []}

    monkeypatch.setattr("app.ai.rag.pipeline.generate_follow_up_answer", fake_follow_up)
    res = await converse_turn(
        situation="My laptop crashed before submission.",
        latest_message="I cannot access my Google account.",
        history=[{"role": "user", "content": "I saved the assignment in Google Docs."}],
        blocked_actions=["Restart laptop"],
        constraints=["Phone only"],
    )
    assert res["category"] == "digital_device_recovery"
    assert res["needs_replan"] is True
    assert any("Google Docs" in b for b in captured["context_blocks"])
    assert any("Phone only" in b for b in captured["context_blocks"])


@pytest.mark.anyio
async def test_converse_turn_scholarship_payment_asks_clarification(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fake_follow_up(**kwargs):
        return {"answer": "Check your bank statement for the transaction.", "cited_urls": []}

    monkeypatch.setattr("app.ai.rag.pipeline.generate_follow_up_answer", fake_follow_up)
    res = await converse_turn(
        situation="My scholarship application deadline is today.",
        latest_message="I submitted the form but the payment failed.",
    )
    assert res["category"] == "scholarships_exams_applications"
    assert res["clarification_question"] is not None


@pytest.mark.anyio
async def test_converse_turn_emotional_and_resolution_confirmation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fake_follow_up(**kwargs):
        return {"answer": "Take a short breath and focus on one topic for tomorrow.", "cited_urls": []}

    monkeypatch.setattr("app.ai.rag.pipeline.generate_follow_up_answer", fake_follow_up)
    emo = await converse_turn(
        situation="My relationship ended and I cannot concentrate.",
        latest_message="I have an examination tomorrow.",
    )
    assert emo["category"] in (
        "emotional_relationship",
        "academic_difficulties",
        "scholarships_exams_applications",
    )

    done = await converse_turn(
        situation="My laptop crashed.",
        latest_message="Everything is resolved now.",
    )
    assert done["needs_resolution_confirmation"] is True
