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


def test_ai_service_url_dispatches_plan_replan_follow_up_and_persists_sources(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[dict[str, object]] = []
    plan_source = {
        "title": "Campus Cloud Triage Guide",
        "url": "https://reclaim.docs/cloud-triage",
        "snippet": "Check Drive revision history first.",
        "source_id": "doc-cloud-1",
    }
    action_source = {
        "title": "Drive Version Recovery",
        "url": "https://reclaim.docs/drive-history",
        "snippet": "Open Google Drive on mobile to confirm latest draft.",
        "source_id": "doc-drive-2",
    }
    replan_source = {
        "title": "Peer Device Checklist",
        "url": "https://reclaim.docs/peer-device",
        "snippet": "Borrow a lab or roommate device for final export.",
        "source_id": "doc-peer-3",
    }
    followup_source = {
        "title": "Extension Request Template",
        "url": "https://reclaim.docs/extension-note",
        "snippet": "Include crash timestamp and recovered draft status.",
        "source_id": "doc-ext-4",
    }

    def _fake_post(url: str, json: dict, timeout: float, headers: dict | None = None) -> httpx.Response:
        calls.append({"url": url, "json": json, "timeout": timeout, "headers": headers or {}})
        request = httpx.Request("POST", url)
        if url.endswith("/plan"):
            return httpx.Response(
                200,
                request=request,
                json={
                    "summary": "AI generated plan",
                    "sources": [plan_source],
                    "actions": [
                        {
                            "title": "Check cloud sync",
                            "description": "Verify Drive",
                            "priority": "high",
                            "position": 0,
                            "sources": [action_source],
                        },
                        {
                            "title": "Notify lead",
                            "description": "Send ETA",
                            "priority": "medium",
                            "position": 1,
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
                "summary": "AI replanned checklist",
                "sources": [replan_source],
                "actions": [
                    {
                        "title": "Use backup laptop",
                        "description": "Borrow peer machine",
                        "priority": "high",
                        "position": 0,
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

        # 1. Generate plan -> persists plan-level and action-level sources
        plan_res = client.post(f"/api/v1/situations/{sit_id}/plan", headers=headers)
        assert plan_res.status_code == 201
        v1 = plan_res.json()
        assert v1["version"] == 1
        assert v1["sources"][0]["title"] == "Campus Cloud Triage Guide"
        assert v1["actions"][0]["sources"][0]["title"] == "Drive Version Recovery"
        assert v1["actions"][1]["sources"] == []
        assert calls[0]["url"] == "https://ai.reclaim.internal/plan"
        assert calls[0]["timeout"] == 12.5
        assert calls[0]["headers"]["Authorization"] == "Bearer test-ai-key-123"

        # 2. Verify persisted sources survive subsequent GET calls
        fetched_plan = client.get(f"/api/v1/situations/{sit_id}/plan", headers=headers).json()
        assert fetched_plan["sources"][0]["source_id"] == "doc-cloud-1"
        assert fetched_plan["actions"][0]["sources"][0]["source_id"] == "doc-drive-2"
        fetched_sit = client.get(f"/api/v1/situations/{sit_id}", headers=headers).json()
        assert fetched_sit["latest_plan"]["sources"][0]["url"] == "https://reclaim.docs/cloud-triage"

        # 3. Complete first action before follow-up and replanning
        first_id = v1["actions"][0]["id"]
        assert (
            client.patch(
                f"/api/v1/actions/{first_id}",
                headers=headers,
                json={"status": "completed"},
            ).status_code
            == 200
        )

        # 4. Non-mutating follow-up (accepts question or reason alias, does not alter plan/version)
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
        assert calls[1]["json"]["latest_plan"]["version"] == 1

        # Also accept "reason" alias for backward compatibility
        fu_alias = client.post(
            f"/api/v1/situations/{sit_id}/follow-up",
            headers=headers,
            json={"reason": "Should I attach screenshots?"},
        )
        assert fu_alias.status_code == 200

        # Confirm follow-up did NOT increment version or mutate actions
        after_followup_sit = client.get(f"/api/v1/situations/{sit_id}", headers=headers).json()
        assert len(after_followup_sit["plans"]) == 1
        assert after_followup_sit["latest_plan"]["version"] == 1
        assert len(after_followup_sit["latest_plan"]["actions"]) == 2

        # 5. Replan preserves completed actions + their sources and persists new plan/action sources
        replan_res = client.post(
            f"/api/v1/situations/{sit_id}/replan",
            headers=headers,
            json={"reason": "Lab closed early", "new_constraints": ["No lab PC"]},
        )
        assert replan_res.status_code == 201
        v2 = replan_res.json()
        assert v2["version"] == 2
        assert v2["sources"][0]["source_id"] == "doc-peer-3"
        assert [a["title"] for a in v2["actions"]] == ["Check cloud sync", "Use backup laptop"]
        assert v2["actions"][0]["status"] == "completed"
        assert v2["actions"][0]["sources"][0]["source_id"] == "doc-drive-2"
        assert v2["actions"][1]["sources"][0]["source_id"] == "doc-peer-3"
    finally:
        get_settings.cache_clear()


@pytest.mark.parametrize(
    "exc_or_status",
    [httpx.ReadTimeout("timed out"), 502],
)
def test_ai_service_timeout_or_upstream_error_returns_503(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    exc_or_status: object,
) -> None:
    def _failing_post(url: str, json: dict, timeout: float, headers: dict | None = None) -> httpx.Response:
        if isinstance(exc_or_status, Exception):
            raise exc_or_status
        return httpx.Response(int(exc_or_status), request=httpx.Request("POST", url))

    monkeypatch.setenv("AI_SERVICE_URL", "https://ai.reclaim.internal")
    get_settings.cache_clear()
    monkeypatch.setattr(httpx, "post", _failing_post)

    try:
        headers = _register_headers(client, f"ai-fail-{type(exc_or_status).__name__}@reclaim.app")
        sit_id = client.post(
            "/api/v1/situations",
            headers=headers,
            json={
                "title": "Upstream failure test",
                "description": "Verify 503 fallback",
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
    finally:
        get_settings.cache_clear()
