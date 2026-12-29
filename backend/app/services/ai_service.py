"""AI/RAG service boundary and HTTP adapter contract.

Upstream HTTP Contract (configured via ``AI_SERVICE_URL``):
- ``POST {AI_SERVICE_URL}/plan``
  - Headers: ``Content-Type: application/json`` and optional
    ``Authorization: Bearer <AI_SERVICE_API_KEY>`` when ``AI_SERVICE_API_KEY`` is set.
  - Timeout: ``AI_SERVICE_TIMEOUT_SECONDS`` (default ``20.0`` seconds).
  - Request JSON::

      {
        "situation": {"id": "...", "title": "...", "description": "...", "category": "...", "urgency": "..."},
        "context": {
          "available_resources": [...],
          "constraints": [...],
          "clarification_answers": {...},
          "deadline": "ISO-8601 | null"
        },
        "additional_notes": "string | null"
      }

  - Response JSON (200 OK)::

      {
        "summary": "Non-diagnostic recovery plan overview",
        "sources": [
          {"title": "...", "url": "...", "snippet": "...", "source_id": "..."}
        ],
        "actions": [
          {
            "title": "...",
            "description": "...",
            "priority": "high|medium|low",
            "position": 0,
            "sources": [{"title": "...", "url": "...", "snippet": "...", "source_id": "..."}]
          }
        ]
      }

- ``POST {AI_SERVICE_URL}/replan``
  - Same headers, timeout, and response JSON as ``/plan``.
  - Request JSON adds ``completed_actions``, ``reason``, and ``new_constraints``.

- ``POST {AI_SERVICE_URL}/follow-up``
  - Same headers and timeout as ``/plan``.
  - Request JSON::

      {
        "situation": {"id": "...", "title": "...", "description": "...", "category": "...", "urgency": "..."},
        "context": {...},
        "question": "Follow-up question from user",
        "latest_plan": {"id": "...", "version": 1, "summary": "...", "actions": [...]}
      }

  - Response JSON (200 OK)::

      {
        "answer": "Direct non-mutating guidance response",
        "sources": [
          {"title": "...", "url": "...", "snippet": "...", "source_id": "..."}
        ]
      }

Error Schema Returned by FastAPI (503 Service Unavailable):
- Triggered whenever ``AI_SERVICE_URL`` is unset, the upstream call times out,
  returns a non-2xx HTTP status, or returns an invalid payload::

      {
        "detail": {
          "code": "ai_service_unavailable",
          "message": "AI recovery planning service ..."
        }
      }
"""

from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx

from app.core.config import get_settings
from app.models.recovery import RecoveryPlan
from app.models.situation import Situation, SituationContext


class AIServiceUnavailableError(Exception):
    """Raised when the external/downstream AI planning service is not configured or unreachable."""


@dataclass(frozen=True)
class AIPlannedAction:
    """Normalized action returned by Pratham's AI/RAG service."""

    title: str
    description: str = ""
    priority: str = "medium"
    position: int = 0
    sources: list[dict[str, Any]] = field(default_factory=list)


@dataclass(frozen=True)
class AIPlanOutput:
    """Normalized recovery plan returned by Pratham's AI/RAG service."""

    summary: str
    actions: list[AIPlannedAction]
    sources: list[dict[str, Any]] = field(default_factory=list)


@dataclass(frozen=True)
class AIFollowUpOutput:
    """Normalized non-mutating follow-up answer and citations from AI/RAG."""

    answer: str
    sources: list[dict[str, Any]] = field(default_factory=list)


class RecoveryAIService(Protocol):
    """Integration interface for Pratham's AI/RAG recovery planning service."""

    def generate_plan(
        self,
        situation: Situation,
        context: SituationContext | None,
        additional_notes: str | None = None,
    ) -> AIPlanOutput: ...

    def replan(
        self,
        situation: Situation,
        context: SituationContext | None,
        current_plan: RecoveryPlan | None,
        reason: str,
        new_constraints: Any,
        additional_notes: str | None = None,
    ) -> AIPlanOutput: ...

    def follow_up(
        self,
        situation: Situation,
        context: SituationContext | None,
        latest_plan: RecoveryPlan | None,
        question: str,
    ) -> AIFollowUpOutput: ...


class UnconfiguredAIService:
    """Default adapter when Pratham's AI/RAG service is not yet connected."""

    def generate_plan(
        self,
        situation: Situation,
        context: SituationContext | None,
        additional_notes: str | None = None,
    ) -> AIPlanOutput:
        raise AIServiceUnavailableError(
            "AI recovery planning service is not configured or unavailable."
        )

    def replan(
        self,
        situation: Situation,
        context: SituationContext | None,
        current_plan: RecoveryPlan | None,
        reason: str,
        new_constraints: Any,
        additional_notes: str | None = None,
    ) -> AIPlanOutput:
        raise AIServiceUnavailableError(
            "AI recovery planning service is not configured or unavailable."
        )

    def follow_up(
        self,
        situation: Situation,
        context: SituationContext | None,
        latest_plan: RecoveryPlan | None,
        question: str,
    ) -> AIFollowUpOutput:
        raise AIServiceUnavailableError(
            "AI recovery planning service is not configured or unavailable."
        )


def _normalize_sources(raw_sources: Any) -> list[dict[str, Any]]:
    if raw_sources is None:
        return []
    if not isinstance(raw_sources, list):
        raise AIServiceUnavailableError("AI service returned invalid sources format.")

    normalized: list[dict[str, Any]] = []
    for item in raw_sources:
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()
        if not title:
            continue
        entry: dict[str, Any] = {**item, "title": title}
        if item.get("url") is not None:
            entry["url"] = str(item["url"]).strip() or None
        if item.get("snippet") is not None:
            entry["snippet"] = str(item["snippet"]).strip() or None
        if item.get("source_id") is not None:
            entry["source_id"] = str(item["source_id"]).strip() or None
        normalized.append(entry)
    return normalized


class RemoteHTTPAIService:
    """HTTP adapter for Pratham's AI/RAG service when AI_SERVICE_URL is configured."""

    def __init__(
        self,
        base_url: str,
        timeout_seconds: float = 20.0,
        api_key: str = "",
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.api_key = api_key.strip()

    def _build_headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    def _serialize_situation(self, situation: Situation) -> dict[str, Any]:
        return {
            "id": str(situation.id),
            "title": situation.title,
            "description": situation.description,
            "category": situation.category,
            "urgency": situation.urgency,
        }

    def _serialize_context(self, context: SituationContext | None) -> dict[str, Any] | None:
        if context is None:
            return None
        return {
            "available_resources": context.available_resources,
            "constraints": context.constraints,
            "clarification_answers": context.clarification_answers,
            "deadline": context.deadline.isoformat() if context.deadline else None,
        }

    def _serialize_latest_plan(self, plan: RecoveryPlan | None) -> dict[str, Any] | None:
        if plan is None:
            return None
        return {
            "id": str(plan.id),
            "version": plan.version,
            "summary": plan.summary,
            "sources": plan.sources,
            "actions": [
                {
                    "id": str(a.id),
                    "title": a.title,
                    "description": a.description,
                    "priority": a.priority,
                    "status": a.status,
                    "position": a.position,
                }
                for a in plan.actions
            ],
        }

    def _raw_post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            response = httpx.post(
                f"{self.base_url}{path}",
                json=payload,
                headers=self._build_headers(),
                timeout=self.timeout_seconds,
            )
            response.raise_for_status()
            data = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise AIServiceUnavailableError(
                "AI recovery planning service could not be reached."
            ) from exc
        if not isinstance(data, dict):
            raise AIServiceUnavailableError("AI service returned an invalid response payload.")
        return data

    def _post_plan(self, path: str, payload: dict[str, Any]) -> AIPlanOutput:
        data = self._raw_post(path, payload)
        summary = str(data.get("summary") or "").strip()
        raw_actions = data.get("actions")
        if not summary or not isinstance(raw_actions, list):
            raise AIServiceUnavailableError("AI service returned an invalid plan payload.")

        plan_sources = _normalize_sources(data.get("sources"))
        actions: list[AIPlannedAction] = []
        for idx, item in enumerate(raw_actions):
            if not isinstance(item, dict) or not str(item.get("title") or "").strip():
                continue
            actions.append(
                AIPlannedAction(
                    title=str(item["title"]).strip(),
                    description=str(item.get("description") or "").strip(),
                    priority=str(item.get("priority") or "medium").strip(),
                    position=int(item.get("position", idx)),
                    sources=_normalize_sources(item.get("sources")),
                )
            )
        return AIPlanOutput(summary=summary, actions=actions, sources=plan_sources)

    def generate_plan(
        self,
        situation: Situation,
        context: SituationContext | None,
        additional_notes: str | None = None,
    ) -> AIPlanOutput:
        return self._post_plan(
            "/plan",
            {
                "situation": self._serialize_situation(situation),
                "context": self._serialize_context(context),
                "additional_notes": additional_notes,
            },
        )

    def replan(
        self,
        situation: Situation,
        context: SituationContext | None,
        current_plan: RecoveryPlan | None,
        reason: str,
        new_constraints: Any,
        additional_notes: str | None = None,
    ) -> AIPlanOutput:
        completed_actions = (
            [
                {
                    "title": a.title,
                    "description": a.description,
                    "priority": a.priority,
                    "sources": a.sources,
                }
                for a in current_plan.actions
                if a.status == "completed"
            ]
            if current_plan is not None
            else []
        )
        return self._post_plan(
            "/replan",
            {
                "situation": self._serialize_situation(situation),
                "context": self._serialize_context(context),
                "completed_actions": completed_actions,
                "reason": reason,
                "new_constraints": new_constraints,
                "additional_notes": additional_notes,
            },
        )

    def follow_up(
        self,
        situation: Situation,
        context: SituationContext | None,
        latest_plan: RecoveryPlan | None,
        question: str,
    ) -> AIFollowUpOutput:
        data = self._raw_post(
            "/follow-up",
            {
                "situation": self._serialize_situation(situation),
                "context": self._serialize_context(context),
                "question": question,
                "latest_plan": self._serialize_latest_plan(latest_plan),
            },
        )
        answer = str(data.get("answer") or "").strip()
        if not answer:
            raise AIServiceUnavailableError("AI service returned an empty follow-up answer.")
        sources = _normalize_sources(data.get("sources"))
        return AIFollowUpOutput(answer=answer, sources=sources)


def get_ai_service() -> RecoveryAIService:
    """FastAPI dependency returning the configured AI/RAG service or unconfigured 503 stub."""
    settings = get_settings()
    if settings.ai_service_url.strip():
        return RemoteHTTPAIService(
            base_url=settings.ai_service_url,
            timeout_seconds=settings.ai_service_timeout_seconds,
            api_key=settings.ai_service_api_key,
        )
    return UnconfiguredAIService()
