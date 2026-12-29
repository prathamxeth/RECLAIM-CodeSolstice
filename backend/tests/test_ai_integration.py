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


def test_ai_service_url_dispatches_plan_and_replan_with_timeout(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[dict[str, object]] = []

    def _fake_post(url: str, json: dict, timeout: float, headers: dict | None = None) -> httpx.Response:
        calls.append({"url": url, "json": json, "timeout": timeout, "headers": headers or {}})
        request = httpx.Request("POST", url)
        if url.endswith("/plan"):
            return httpx.Response(
                200,
                request=request,
                json={
                    "summary": "AI generated plan",
                    "actions": [
                        {
                            "title": "Check cloud sync",
                            "description": "Verify Drive",
                            "priority": "high",
                            "position": 0,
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
        return httpx.Response(
            200,
            request=request,
            json={
                "summary": "AI replanned checklist",
                "actions": [
                    {
                        "title": "Use backup laptop",
                        "description": "Borrow peer machine",
                        "priority": "high",
                        "position": 0,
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

        plan_res = client.post(f"/api/v1/situations/{sit_id}/plan", headers=headers)
        assert plan_res.status_code == 201
        v1 = plan_res.json()
        assert v1["version"] == 1
        assert len(v1["actions"]) == 2
        assert calls[0]["url"] == "https://ai.reclaim.internal/plan"
        assert calls[0]["timeout"] == 12.5
        assert calls[0]["headers"]["Authorization"] == "Bearer test-ai-key-123"

        # Complete first action before replanning
        first_id = v1["actions"][0]["id"]
        assert (
            client.patch(
                f"/api/v1/actions/{first_id}",
                headers=headers,
                json={"status": "completed"},
            ).status_code
            == 200
        )

        replan_res = client.post(
            f"/api/v1/situations/{sit_id}/replan",
            headers=headers,
            json={"reason": "Lab closed early", "new_constraints": ["No lab PC"]},
        )
        assert replan_res.status_code == 201
        v2 = replan_res.json()
        assert v2["version"] == 2
        assert [a["title"] for a in v2["actions"]] == ["Check cloud sync", "Use backup laptop"]
        assert v2["actions"][0]["status"] == "completed"
        assert calls[1]["url"] == "https://ai.reclaim.internal/replan"
        assert calls[1]["timeout"] == 12.5
        assert len(calls[1]["json"]["completed_actions"]) == 1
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
        assert plan_actions[0]["sources"] == [trusted_source]
        assert plan_actions[1]["sources"] == []

        get_plan_res = client.get(f"/api/v1/situations/{sit_id}/plan", headers=headers)
        assert get_plan_res.status_code == 200
        assert get_plan_res.json()["actions"][0]["sources"] == [trusted_source]
        assert get_plan_res.json()["actions"][1]["sources"] == []

        # Complete the first action so replan preserves its sources
        first_action_id = plan_actions[0]["id"]
        patch_res = client.patch(
            f"/api/v1/actions/{first_action_id}",
            headers=headers,
            json={"status": "completed"},
        )
        assert patch_res.status_code == 200
        assert patch_res.json()["sources"] == [trusted_source]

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
        assert replanned_actions[0]["sources"] == [trusted_source]
        assert replanned_actions[1]["sources"] == [replanned_source]

        sit_res = client.get(f"/api/v1/situations/{sit_id}", headers=headers)
        assert sit_res.status_code == 200
        assert sit_res.json()["latest_plan"]["actions"][0]["sources"] == [trusted_source]
        assert sit_res.json()["latest_plan"]["actions"][1]["sources"] == [replanned_source]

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
