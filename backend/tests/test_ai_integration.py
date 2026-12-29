import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings


def _register_headers(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"name": "AI Test", "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_ai_service_url_dispatches_live_contract_and_persists_sources(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[dict[str, object]] = []
    action_source = {
        "id": "chunk-drive-2",
        "source_id": "doc-drive-2",
        "title": "Drive Version Recovery",
        "url": "https://reclaim.docs/drive-history",
        "excerpt": "Open Google Drive on mobile to confirm latest draft.",
        "snippet": "Open Google Drive on mobile to confirm latest draft.",
    }
    replan_source = {
        "id": "chunk-peer-3",
        "source_id": "doc-peer-3",
        "title": "Peer Device Checklist",
        "url": "https://reclaim.docs/peer-device",
        "excerpt": "Borrow a lab or roommate device for final export.",
    }
    followup_source = {
        "id": "chunk-ext-4",
        "source_id": "doc-ext-4",
        "title": "Extension Request Template",
        "url": "https://reclaim.docs/extension-note",
        "snippet": "Include crash timestamp and recovered draft status.",
    }

    def _fake_post(url: str, json: dict, timeout: float, headers: dict | None = None) -> httpx.Response:
        calls.append({"url": url, "json": json, "timeout": timeout, "headers": headers or {}})
        request = httpx.Request("POST", url)
        if url.endswith("/plan"):
            # Simulate live AI/RAG response shape: title, summary, optional explanation,
            # actions with explanation (no description/priority/position) and per-action sources.
            return httpx.Response(
                200,
                request=request,
                json={
                    "title": "Laptop Crash Recovery Plan",
                    "summary": "Immediate cloud triage and alternate device steps.",
                    "explanation": "Grounded in academic backup recovery guidance.",
                    "actions": [
                        {
                            "id": "1",
                            "title": "Check cloud sync",
                            "completed": False,
                            "explanation": "Verify Google Drive revision history.",
                            "sources": [action_source],
                        },
                        {
                            "id": "2",
                            "title": "Notify lead",
                            "completed": False,
                            "explanation": "Send concise status update.",
                            "sources": [],
                        },
                    ],
                },
            )
        if url.endswith("/follow-up"):
            return httpx.Response(
                200,
                request=request,
                json={
                    "answer": "Send a brief email with your Drive revision timestamp.",
                    "sources": [followup_source],
                },
            )
        return httpx.Response(
            200,
            request=request,
            json={
                "title": "Adapted Laptop Recovery Plan",
                "summary": "AI replanned checklist",
                "actions": [
                    {
                        "id": "1",
                        "title": "Use backup laptop",
                        "completed": False,
                        "explanation": "Borrow peer machine",
                        "sources": [replan_source],
                    }
                ],
            },
        )

    monkeypatch.setenv("AI_SERVICE_URL", "https://ai.reclaim.internal")
    monkeypatch.setenv("AI_SERVICE_API_KEY", "test-ai-key-123")
    monkeypatch.setenv("AI_SERVICE_TIMEOUT_SECONDS", "12.5")
    get_settings.cache_clear()
    monkeypatch.setattr(httpx, "post", _fake_post)

    try:
        headers = _register_headers(client, "ai-dispatch@reclaim.app")
        sit_id = client.post(
            "/api/v1/situations",
            headers=headers,
            json={
                "title": "Laptop failure",
                "description": "Won't boot before demo",
                "category": "tech",
                "urgency": "high",
            },
        ).json()["id"]

        # 1. Generate plan -> verifies live string payload + both auth headers + defaults + sources
        plan_res = client.post(f"/api/v1/situations/{sit_id}/plan", headers=headers)
        assert plan_res.status_code == 201
        v1 = plan_res.json()
        assert v1["version"] == 1
        assert v1["title"] == "Laptop Crash Recovery Plan"
        assert v1["explanation"] == "Grounded in academic backup recovery guidance."
        assert v1["sources"][0]["source_id"] == "doc-drive-2"
        assert v1["actions"][0]["description"] == "Verify Google Drive revision history."
        assert v1["actions"][0]["priority"] == "medium"
        assert v1["actions"][0]["position"] == 0
        assert v1["actions"][0]["sources"][0]["source_id"] == "doc-drive-2"
        assert v1["actions"][1]["position"] == 1
        assert v1["actions"][1]["sources"] == []

        assert calls[0]["url"] == "https://ai.reclaim.internal/plan"
        assert isinstance(calls[0]["json"]["situation"], str)
        assert calls[0]["timeout"] == 12.5
        assert calls[0]["headers"]["Authorization"] == "Bearer test-ai-key-123"
        assert calls[0]["headers"]["X-Api-Key"] == "test-ai-key-123"

        # 2. Duplicate /plan protection: calling /plan again returns existing v1 without creating v2
        dup_plan = client.post(f"/api/v1/situations/{sit_id}/plan", headers=headers)
        assert dup_plan.status_code == 201
        assert dup_plan.json()["id"] == v1["id"]
        assert len(calls) == 1

        # 3. Verify persisted title/explanation/sources survive subsequent GET calls
        fetched_plan = client.get(f"/api/v1/situations/{sit_id}/plan", headers=headers).json()
        assert fetched_plan["title"] == "Laptop Crash Recovery Plan"
        assert fetched_plan["sources"][0]["source_id"] == "doc-drive-2"
        assert fetched_plan["actions"][0]["sources"][0]["source_id"] == "doc-drive-2"

        # 4. Complete first action before follow-up and replanning
        first_id = v1["actions"][0]["id"]
        assert (
            client.patch(
                f"/api/v1/actions/{first_id}",
                headers=headers,
                json={"status": "completed"},
            ).status_code
            == 200
        )

        # 5. Non-mutating follow-up
        fu_res = client.post(
            f"/api/v1/situations/{sit_id}/follow-up",
            headers=headers,
            json={"question": "How should I word the extension email?"},
        )
        assert fu_res.status_code == 200
        fu_data = fu_res.json()
        assert "Drive revision timestamp" in fu_data["answer"]
        assert fu_data["sources"][0]["source_id"] == "doc-ext-4"
        assert calls[1]["url"] == "https://ai.reclaim.internal/follow-up"
        assert isinstance(calls[1]["json"]["situation"], str)

        # 6. Replan -> sends completed_actions as list[str] and new_constraints as str
        replan_res = client.post(
            f"/api/v1/situations/{sit_id}/replan",
            headers=headers,
            json={"reason": "Lab closed early", "new_constraints": ["No lab PC"]},
        )
        assert replan_res.status_code == 201
        v2 = replan_res.json()
        assert v2["version"] == 2
        assert v2["title"] == "Adapted Laptop Recovery Plan"
        assert calls[2]["url"] == "https://ai.reclaim.internal/replan"
        assert calls[2]["json"]["completed_actions"] == ["Check cloud sync"]
        assert calls[2]["json"]["new_constraints"] == "No lab PC"
        assert [a["title"] for a in v2["actions"]] == ["Check cloud sync", "Use backup laptop"]
        assert v2["actions"][0]["status"] == "completed"
        assert v2["actions"][0]["sources"][0]["source_id"] == "doc-drive-2"
        assert v2["actions"][1]["sources"][0]["snippet"] == "Borrow a lab or roommate device for final export."
    finally:
        get_settings.cache_clear()


@pytest.mark.parametrize(
    "exc_or_payload",
    [
        httpx.ReadTimeout("timed out"),
        502,
        503,
        {"title": "Empty actions", "summary": "Broken", "actions": []},
        "invalid-non-json",
    ],
)
def test_ai_service_failures_return_503_with_zero_partial_writes(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    exc_or_payload: object,
) -> None:
    def _failing_post(url: str, json: dict, timeout: float, headers: dict | None = None) -> httpx.Response:
        if isinstance(exc_or_payload, Exception):
            raise exc_or_payload
        req = httpx.Request("POST", url)
        if isinstance(exc_or_payload, int):
            return httpx.Response(exc_or_payload, request=req)
        if isinstance(exc_or_payload, dict):
            return httpx.Response(200, request=req, json=exc_or_payload)
        return httpx.Response(200, request=req, text=str(exc_or_payload))

    monkeypatch.setenv("AI_SERVICE_URL", "https://ai.reclaim.internal")
    get_settings.cache_clear()
    monkeypatch.setattr(httpx, "post", _failing_post)

    try:
        headers = _register_headers(client, f"ai-fail-{abs(hash(str(exc_or_payload)))}@reclaim.app")
        sit_id = client.post(
            "/api/v1/situations",
            headers=headers,
            json={
                "title": "Upstream failure test",
                "description": "Verify 503 fallback and zero partial writes",
                "category": "tech",
                "urgency": "high",
            },
        ).json()["id"]

        plan_res = client.post(f"/api/v1/situations/{sit_id}/plan", headers=headers)
        assert plan_res.status_code == 503
        assert plan_res.json()["detail"]["code"] == "ai_service_unavailable"

        replan_res = client.post(
            f"/api/v1/situations/{sit_id}/replan",
            headers=headers,
            json={"reason": "Retry"},
        )
        assert replan_res.status_code == 503
        assert replan_res.json()["detail"]["code"] == "ai_service_unavailable"

        followup_res = client.post(
            f"/api/v1/situations/{sit_id}/follow-up",
            headers=headers,
            json={"question": "Any advice?"},
        )
        assert followup_res.status_code == 503
        assert followup_res.json()["detail"]["code"] == "ai_service_unavailable"

        # Confirm zero partial RecoveryPlan or Action rows were persisted
        sit_detail = client.get(f"/api/v1/situations/{sit_id}", headers=headers).json()
        assert sit_detail["plans"] == []
        assert sit_detail["latest_plan"] is None
    finally:
        get_settings.cache_clear()


def test_ai_service_sources_persist_and_filter_across_plan_and_replan(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    trusted_source = {
        "title": "CERT-In Banking Fraud Advisory",
        "url": "https://www.cert-in.org.in/s2cMainServlet?pageid=PUBVLNOTES01",
        "excerpt": "Report unauthorized UPI transactions immediately.",
    }
    replanned_source = {
        "title": "RBI Ombudsman Portal",
        "url": "https://cms.rbi.org.in/",
        "excerpt": "Escalate unresolved bank complaints after 30 days.",
    }

    def _fake_post(url: str, json: dict, timeout: float, headers: dict | None = None) -> httpx.Response:
        if url.endswith("/plan"):
            payload = {
                "summary": "Immediate containment plan",
                "actions": [
                    {
                        "title": "Freeze compromised account",
                        "description": "Call bank helpline",
                        "priority": "urgent",
                        "position": 1,
                        "sources": [
                            trusted_source,
                            {"title": "Untrusted JS", "url": "javascript:alert(1)", "excerpt": "bad"},
                            {"title": "", "url": "https://example.com/missing-title"},
                            "not-a-dict",
                        ],
                    },
                    {
                        "title": "Record transaction timestamps",
                        "description": "Keep SMS alerts",
                        "priority": "high",
                        "position": 2,
                        "sources": [],
                    },
                ],
            }
        else:
            payload = {
                "summary": "Escalated recovery plan",
                "actions": [
                    {
                        "title": "File RBI ombudsman complaint",
                        "description": "Attach bank reference number",
                        "priority": "high",
                        "position": 1,
                        "sources": [replanned_source],
                    }
                ],
            }
        return httpx.Response(200, json=payload, request=httpx.Request("POST", url))

    monkeypatch.setenv("AI_SERVICE_URL", "https://ai.reclaim.internal")
    get_settings.cache_clear()
    monkeypatch.setattr(httpx, "post", _fake_post)

    try:
        headers = _register_headers(client, "ai-sources@reclaim.app")
        sit_id = client.post(
            "/api/v1/situations",
            headers=headers,
            json={
                "title": "UPI debit without consent",
                "description": "Unauthorized transfer occurred",
                "category": "financial",
                "urgency": "critical",
            },
        ).json()["id"]

        plan_res = client.post(f"/api/v1/situations/{sit_id}/plan", headers=headers)
        assert plan_res.status_code == 201
        plan_actions = plan_res.json()["actions"]
        assert len(plan_actions[0]["sources"]) == 2
        assert plan_actions[0]["sources"][0]["title"] == trusted_source["title"]
        assert plan_actions[0]["sources"][0]["url"] == trusted_source["url"]
        assert plan_actions[0]["sources"][0]["snippet"] == trusted_source["excerpt"]
        assert plan_actions[0]["sources"][1]["title"] == "Untrusted JS"
        assert plan_actions[0]["sources"][1]["url"] is None
        assert plan_actions[1]["sources"] == []

        get_plan_res = client.get(f"/api/v1/situations/{sit_id}/plan", headers=headers)
        assert get_plan_res.status_code == 200
        assert get_plan_res.json()["actions"][0]["sources"][0]["url"] == trusted_source["url"]
        assert get_plan_res.json()["actions"][1]["sources"] == []

        # Complete the first action so replan preserves its sources
        first_action_id = plan_actions[0]["id"]
        patch_res = client.patch(
            f"/api/v1/actions/{first_action_id}",
            headers=headers,
            json={"status": "completed"},
        )
        assert patch_res.status_code == 200
        assert patch_res.json()["sources"][0]["url"] == trusted_source["url"]

        replan_res = client.post(
            f"/api/v1/situations/{sit_id}/replan",
            headers=headers,
            json={"reason": "Bank did not respond in 24h"},
        )
        assert replan_res.status_code == 201
        replanned_actions = replan_res.json()["actions"]
        assert [a["title"] for a in replanned_actions] == [
            "Freeze compromised account",
            "File RBI ombudsman complaint",
        ]
        assert replanned_actions[0]["sources"][0]["url"] == trusted_source["url"]
        assert replanned_actions[1]["sources"][0]["url"] == replanned_source["url"]
        assert replanned_actions[1]["sources"][0]["snippet"] == replanned_source["excerpt"]

        sit_res = client.get(f"/api/v1/situations/{sit_id}", headers=headers)
        assert sit_res.status_code == 200
        assert sit_res.json()["latest_plan"]["actions"][0]["sources"][0]["url"] == trusted_source["url"]
        assert sit_res.json()["latest_plan"]["actions"][1]["sources"][0]["url"] == replanned_source["url"]

        # Manual actions without sources remain backward-compatible with []
        manual_res = client.post(
            f"/api/v1/situations/{sit_id}/actions",
            headers=headers,
            json={"title": "Save bank complaint receipt", "priority": "medium"},
        )
        assert manual_res.status_code == 201
        assert manual_res.json()["sources"] == []
    finally:
        get_settings.cache_clear()
