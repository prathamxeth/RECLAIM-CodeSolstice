"""AI/RAG service boundary and HTTP adapter contract.

Verified Upstream HTTP Contract (``https://reclaim-codesolstice-bx5l.onrender.com/openapi.json``):
- ``POST {AI_SERVICE_URL}/plan``
  - Headers: ``Content-Type: application/json`` and, when ``AI_SERVICE_API_KEY`` is set,
    both ``Authorization: Bearer <AI_SERVICE_API_KEY>`` and ``X-Api-Key: <AI_SERVICE_API_KEY>``.
  - Timeout: ``AI_SERVICE_TIMEOUT_SECONDS`` (default ``45.0`` seconds).
  - Request JSON (``PlanAdapterRequest``)::

      {
        "situation": "string (1..4000 chars)",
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
        "title": "Non-diagnostic plan title",
        "summary": "Brief recovery plan summary",
        "explanation": "Optional plan-level rationale",
        "sources": [
          {"id": "...", "source_id": "...", "title": "...", "url": "...", "excerpt": "...", "snippet": "..."}
        ],
        "actions": [
          {
            "id": "1",
            "title": "...",
            "completed": false,
            "explanation": "Action rationale mapped to backend description when description is absent",
            "description": "Optional explicit description",
            "priority": "Optional high|medium|low (defaults to medium)",
            "position": 0,
            "sources": [{"id": "...", "source_id": "...", "title": "...", "url": "...", "excerpt": "...", "snippet": "..."}]
          }
        ]
      }

- ``POST {AI_SERVICE_URL}/replan``
  - Same headers, timeout, and response JSON as ``/plan``.
  - Request JSON (``ReplanAdapterRequest``) adds ``completed_actions`` (``list[str]``),
    ``reason`` (``str | null``), and ``new_constraints`` (``str | null``).

- ``POST {AI_SERVICE_URL}/follow-up``
  - Same headers and timeout as ``/plan``.
  - Request JSON (``FollowUpAdapterRequest``)::

      {
        "situation": "string (1..4000 chars)",
        "context": {...},
        "question": "Follow-up question from user (1..2000 chars)",
        "latest_plan": {"id": "...", "version": 1, "summary": "...", "actions": [...]}
      }

  - Response JSON (200 OK)::

      {
        "answer": "Direct non-mutating guidance response",
        "sources": [
          {"id": "...", "source_id": "...", "title": "...", "url": "...", "excerpt": "...", "snippet": "..."}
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

import logging
from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx

from app.core.config import get_settings
from app.models.recovery import RecoveryPlan
from app.models.situation import Situation, SituationContext

logger = logging.getLogger(__name__)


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
    title: str | None = None
    explanation: str | None = None
    sources: list[dict[str, Any]] = field(default_factory=list)


@dataclass(frozen=True)
class AIFollowUpOutput:
    """Normalized non-mutating follow-up answer and citations from AI/RAG."""

    answer: str
    sources: list[dict[str, Any]] = field(default_factory=list)


@dataclass(frozen=True)
class AIConverseOutput:
    """Normalized conversational recovery turn output from AI/RAG."""

    content: str
    sources: list[dict[str, Any]] = field(default_factory=list)
    language_code: str | None = None
    acknowledgment: str | None = None
    clarification: str | None = None
    suggested_next_milestone: str | None = None
    plan_update_recommended: bool = False
    resolution_confirmation_requested: bool = False
    category: str | None = None
    urgency: str | None = None
    safety_concern: bool = False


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
        user_feedback: str | None = None,
    ) -> AIPlanOutput: ...

    def follow_up(
        self,
        situation: Situation,
        context: SituationContext | None,
        latest_plan: RecoveryPlan | None,
        question: str,
    ) -> AIFollowUpOutput: ...

    def converse(
        self,
        *,
        situation_text: str,
        latest_message: str,
        history: list[dict[str, str]],
        current_plan: dict[str, Any] | None,
        completed_actions: list[str],
        blocked_actions: list[str],
        constraints: list[str],
        language: str = "en",
    ) -> AIConverseOutput: ...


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
        user_feedback: str | None = None,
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

    def converse(
        self,
        *,
        situation_text: str,
        latest_message: str,
        history: list[dict[str, str]],
        current_plan: dict[str, Any] | None,
        completed_actions: list[str],
        blocked_actions: list[str],
        constraints: list[str],
        language: str = "en",
    ) -> AIConverseOutput:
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
        if item.get("excerpt") is not None and not entry.get("snippet"):
            entry["snippet"] = str(item["excerpt"]).strip() or None
        if item.get("source_id") is not None:
            entry["source_id"] = str(item["source_id"]).strip() or None
        elif item.get("id") is not None:
            entry["source_id"] = str(item["id"]).strip() or None
        normalized.append(entry)
    return normalized


def _aggregate_action_sources(actions: list[AIPlannedAction]) -> list[dict[str, Any]]:
    aggregated: list[dict[str, Any]] = []
    seen: set[tuple[str | None, str | None, str]] = set()
    for action in actions:
        for src in action.sources:
            key = (src.get("source_id"), src.get("url"), src["title"])
            if key not in seen:
                seen.add(key)
                aggregated.append(src)
    return aggregated


class RemoteHTTPAIService:
    """HTTP adapter for Pratham's AI/RAG service when AI_SERVICE_URL is configured."""

    def __init__(
        self,
        base_url: str,
        timeout_seconds: float = 45.0,
        api_key: str = "",
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.api_key = api_key.strip()

    def _build_headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
            headers["X-Api-Key"] = self.api_key
        return headers

    def _format_situation_text(self, situation: Situation, max_len: int = 1800) -> str:
        title = situation.title.strip()
        description = situation.description.strip()
        if title and title.lower() not in description.lower():
            combined = f"{title}: {description}"
        else:
            combined = description or title
        return combined[:max_len].strip()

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
            "title": plan.title,
            "summary": plan.summary,
            "explanation": plan.explanation,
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
        except httpx.HTTPStatusError as exc:
            logger.warning(
                "AI upstream HTTP error path=%s status=%s",
                path,
                exc.response.status_code,
            )
            raise AIServiceUnavailableError(
                "AI recovery planning service could not be reached."
            ) from exc
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning(
                "AI upstream transport/parse error path=%s type=%s",
                path,
                type(exc).__name__,
            )
            raise AIServiceUnavailableError(
                "AI recovery planning service could not be reached."
            ) from exc
        if not isinstance(data, dict):
            raise AIServiceUnavailableError("AI service returned an invalid response payload.")
        return data

    def _post_plan(self, path: str, payload: dict[str, Any]) -> AIPlanOutput:
        data = self._raw_post(path, payload)
        title = str(data.get("title") or "").strip() or None
        raw_summary = str(data.get("summary") or "").strip()
        explanation = str(data.get("explanation") or "").strip() or None
        raw_actions = data.get("actions")
        if not isinstance(raw_actions, list):
            raise AIServiceUnavailableError("AI service returned an invalid plan payload.")

        actions: list[AIPlannedAction] = []
        for idx, item in enumerate(raw_actions):
            if not isinstance(item, dict) or not str(item.get("title") or "").strip():
                continue
            raw_pos = item.get("position")
            position = int(raw_pos) if isinstance(raw_pos, int) and raw_pos >= 0 else idx
            actions.append(
                AIPlannedAction(
                    title=str(item["title"]).strip(),
                    description=str(
                        item.get("description") or item.get("explanation") or ""
                    ).strip(),
                    priority=str(item.get("priority") or "medium").strip(),
                    position=position,
                    sources=_normalize_sources(item.get("sources")),
                )
            )

        summary = raw_summary or title or ""
        if not summary or not actions:
            raise AIServiceUnavailableError("AI service returned an incomplete plan payload.")

        plan_sources = (
            _normalize_sources(data.get("sources"))
            if data.get("sources") is not None
            else _aggregate_action_sources(actions)
        )
        return AIPlanOutput(
            title=title,
            summary=summary,
            explanation=explanation,
            actions=actions,
            sources=plan_sources,
        )

    def generate_plan(
        self,
        situation: Situation,
        context: SituationContext | None,
        additional_notes: str | None = None,
    ) -> AIPlanOutput:
        notes = additional_notes.strip()[:300] if additional_notes else None
        max_sit = 1950 - (len(notes) + 10 if notes else 0)
        return self._post_plan(
            "/plan",
            {
                "situation": self._format_situation_text(situation, max_len=max(200, max_sit)),
                "context": self._serialize_context(context),
                "additional_notes": notes,
            },
        )

    @staticmethod
    def _format_action_outcome(title: str, note: str | None) -> str:
        clean_title = title.strip()[:160]
        clean_note = (note or "").strip()
        if clean_note:
            return f"{clean_title} ({clean_note})"[:160]
        return clean_title

    def replan(
        self,
        situation: Situation,
        context: SituationContext | None,
        current_plan: RecoveryPlan | None,
        reason: str,
        new_constraints: Any,
        additional_notes: str | None = None,
        user_feedback: str | None = None,
    ) -> AIPlanOutput:
        actions = list(current_plan.actions) if current_plan is not None else []
        completed_actions = [a.title.strip()[:160] for a in actions if a.status == "completed"]
        helpful_actions = [
            self._format_action_outcome(a.title, a.outcome_note)
            for a in actions
            if a.was_helpful is True
        ]
        unhelpful_actions = [
            self._format_action_outcome(a.title, a.outcome_note)
            for a in actions
            if a.was_helpful is False
        ]
        failed_actions = [
            self._format_action_outcome(a.title, a.outcome_note)
            for a in actions
            if a.status == "failed"
        ]
        blocked_actions: list[dict[str, str]] = []
        for a in actions:
            if a.status == "blocked":
                reason_text = (a.blocked_reason or a.outcome_note or "").strip()
                item: dict[str, str] = {"title": a.title.strip()[:160]}
                if reason_text:
                    item["blocked_reason"] = reason_text[:240]
                blocked_actions.append(item)
        skipped_actions = [
            self._format_action_outcome(a.title, a.outcome_note)
            for a in actions
            if a.status == "skipped"
        ]
        if isinstance(new_constraints, list):
            constraints_str = ", ".join(
                str(item).strip() for item in new_constraints if str(item).strip()
            )
        else:
            constraints_str = str(new_constraints).strip() if new_constraints else ""

        feedback_parts = [
            part.strip()
            for part in (user_feedback, getattr(situation, "resolution_feedback", None))
            if isinstance(part, str) and part.strip()
        ]
        merged_feedback = "; ".join(dict.fromkeys(feedback_parts))[:2000] or None

        return self._post_plan(
            "/replan",
            {
                "situation": self._format_situation_text(situation, max_len=1000),
                "context": self._serialize_context(context),
                "completed_actions": completed_actions,
                "helpful_actions": helpful_actions,
                "unhelpful_actions": unhelpful_actions,
                "failed_actions": failed_actions,
                "blocked_actions": blocked_actions,
                "skipped_actions": skipped_actions,
                "user_feedback": merged_feedback,
                "reason": reason.strip()[:400] or None,
                "new_constraints": constraints_str[:400] or None,
                "additional_notes": additional_notes.strip()[:300] if additional_notes else None,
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
                "situation": self._format_situation_text(situation, max_len=3800),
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

    def converse(
        self,
        *,
        situation_text: str,
        latest_message: str,
        history: list[dict[str, str]],
        current_plan: dict[str, Any] | None,
        completed_actions: list[str],
        blocked_actions: list[str],
        constraints: list[str],
        language: str = "en",
    ) -> AIConverseOutput:
        data = self._raw_post(
            "/converse",
            {
                "situation": situation_text[:3800].strip(),
                "latest_message": latest_message[:2000].strip(),
                "history": history,
                "current_plan": current_plan,
                "completed_actions": completed_actions,
                "blocked_actions": blocked_actions,
                "constraints": constraints,
                "language": (language or "en")[:16],
            },
        )
        raw_response = str(data.get("response") or data.get("answer") or "").strip()
        if not raw_response:
            raise AIServiceUnavailableError("AI service returned an empty conversational response.")
        citations = _normalize_sources(
            data.get("citations") if data.get("citations") is not None else data.get("sources")
        )
        clarification = str(data.get("clarification_question") or "").strip() or None
        suggested = str(data.get("suggested_next_action") or "").strip() or None
        acknowledgment = str(data.get("acknowledgment") or "").strip() or None
        return AIConverseOutput(
            content=raw_response,
            sources=citations,
            language_code=str(data.get("language") or language or "").strip() or None,
            acknowledgment=acknowledgment,
            clarification=clarification,
            suggested_next_milestone=suggested,
            plan_update_recommended=bool(data.get("needs_replan", False)),
            resolution_confirmation_requested=bool(
                data.get("needs_resolution_confirmation", False)
            ),
            category=str(data.get("category") or "").strip() or None,
            urgency=str(data.get("urgency") or "").strip() or None,
            safety_concern=bool(data.get("safety_concern", False)),
        )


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
