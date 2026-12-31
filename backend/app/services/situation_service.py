from contextlib import contextmanager
import hashlib
import logging
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Iterator

from fastapi import HTTPException, status
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.security import utcnow
from app.models.recovery import (
    Action,
    ActionEvent,
    CheckIn,
    ConversationMessage,
    RecoveryPlan,
)
from app.models.situation import Situation, SituationContext
from app.models.user import User
from app.schemas.recovery import (
    ActionCreate,
    ActionUpdate,
    CheckInCreate,
    ConversationMessageCreate,
    ConversationMessageRead,
    ConversationTurnResponse,
    DashboardResponse,
    DashboardSituationProgress,
    FollowUpResponse,
    PersistPlanRequest,
    RecoveryPlanRead,
    ReplanRequest,
    SituationContextUpsert,
    SituationCreate,
    SituationDetail,
    SituationResolveRequest,
    SituationUpdate,
    SourceReference,
)
from app.services.ai_service import RecoveryAIService

logger = logging.getLogger(__name__)

_NON_RESOLVED_OUTCOMES: frozenset[str] = frozenset({"partially_resolved", "unresolved"})
_KEY_LOCKS_GUARD = threading.Lock()
_KEY_LOCKS: dict[tuple[Any, ...], list[Any]] = {}


@contextmanager
def _keyed_single_flight(*key_parts: Any) -> Iterator[None]:
    """Serialize in-flight operations sharing the exact lock key tuple."""
    with _KEY_LOCKS_GUARD:
        entry = _KEY_LOCKS.get(key_parts)
        if entry is None:
            entry = [threading.Lock(), 0]
            _KEY_LOCKS[key_parts] = entry
        entry[1] += 1
        lock: threading.Lock = entry[0]

    lock.acquire()
    try:
        yield
    finally:
        lock.release()
        with _KEY_LOCKS_GUARD:
            cur = _KEY_LOCKS.get(key_parts)
            if cur is not None:
                cur[1] -= 1
                if cur[1] <= 0:
                    _KEY_LOCKS.pop(key_parts, None)


@contextmanager
def _turn_single_flight(
    situation_id: uuid.UUID,
    idempotency_key: str | None,
) -> Iterator[None]:
    """Serialize in-flight AI turns sharing the same (situation_id, idempotency_key)."""
    if idempotency_key is None:
        yield
        return

    with _keyed_single_flight("turn", situation_id, idempotency_key):
        yield


def _situation_query(situation_id: uuid.UUID):
    return (
        select(Situation)
        .where(Situation.id == situation_id)
        .options(
            selectinload(Situation.context),
            selectinload(Situation.plans)
            .selectinload(RecoveryPlan.actions)
            .selectinload(Action.events),
            selectinload(Situation.check_ins),
        )
    )


def get_owned_situation(db: Session, user: User, situation_id: uuid.UUID) -> Situation:
    """Fetch a situation with nested relations and verify user ownership."""
    situation = db.scalar(_situation_query(situation_id))
    if situation is None or situation.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Situation not found.",
        )
    return situation


def _sort_plan_actions(plan: RecoveryPlan) -> None:
    plan.actions.sort(key=lambda item: (item.position, item.created_at))
    for action in plan.actions:
        action.events.sort(key=lambda ev: ev.created_at, reverse=True)


def serialize_situation_detail(situation: Situation) -> SituationDetail:
    """Build SituationDetail with plans sorted newest-first and latest_plan populated."""
    ordered_plans = sorted(situation.plans, key=lambda plan: plan.version, reverse=True)
    for plan in ordered_plans:
        _sort_plan_actions(plan)

    detail = SituationDetail.model_validate(situation)
    detail.plans = [RecoveryPlanRead.model_validate(plan) for plan in ordered_plans]
    detail.latest_plan = detail.plans[0] if detail.plans else None
    return detail


def create_situation(db: Session, user: User, payload: SituationCreate) -> SituationDetail:
    """Create a new situation for the authenticated user."""
    situation = Situation(
        user_id=user.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        category=payload.category.strip(),
        urgency=payload.urgency.strip(),
        status="active",
    )
    db.add(situation)
    db.commit()
    logger.info("Created situation id=%s for user id=%s", situation.id, user.id)
    return serialize_situation_detail(get_owned_situation(db, user, situation.id))


def list_situations(
    db: Session, user: User, status_filter: str | None = None
) -> list[Situation]:
    """List situations owned by the user, ordered by most recently updated."""
    stmt = select(Situation).where(Situation.user_id == user.id)
    if status_filter:
        stmt = stmt.where(Situation.status == status_filter)
    stmt = stmt.order_by(Situation.updated_at.desc())
    return list(db.scalars(stmt).all())


def update_situation(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: SituationUpdate,
) -> SituationDetail:
    """Update editable fields on an owned situation."""
    situation = get_owned_situation(db, user, situation_id)
    if payload.title is not None:
        situation.title = payload.title.strip()
    if payload.description is not None:
        situation.description = payload.description.strip()
    if payload.category is not None:
        situation.category = payload.category.strip()
    if payload.urgency is not None:
        situation.urgency = payload.urgency.strip()
    if payload.status is not None:
        situation.status = payload.status
        if payload.status == "resolved":
            if situation.resolved_at is None:
                situation.resolved_at = utcnow()
        elif payload.status == "active":
            situation.resolved_at = None
    if payload.helpfulness_rating is not None:
        situation.helpfulness_rating = payload.helpfulness_rating
    if payload.resolution_outcome is not None:
        cleaned_outcome = payload.resolution_outcome.strip() or None
        situation.resolution_outcome = cleaned_outcome
        if cleaned_outcome and cleaned_outcome.lower() in _NON_RESOLVED_OUTCOMES:
            situation.status = "active"
            situation.resolved_at = None
    if payload.resolution_feedback is not None:
        situation.resolution_feedback = payload.resolution_feedback.strip() or None
    if payload.resolution_mood is not None:
        situation.resolution_mood = payload.resolution_mood.strip() or None
    db.commit()
    return serialize_situation_detail(get_owned_situation(db, user, situation.id))


def resolve_situation(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: SituationResolveRequest,
) -> SituationDetail:
    """Resolve an owned situation only on explicit confirmation, or persist reopening."""
    situation = get_owned_situation(db, user, situation_id)
    cleaned_outcome = (
        payload.resolution_outcome.strip() or None
        if payload.resolution_outcome is not None
        else None
    )
    non_resolved = (
        (not payload.confirmed)
        or payload.continue_recovery
        or bool(cleaned_outcome and cleaned_outcome.lower() in _NON_RESOLVED_OUTCOMES)
    )
    if non_resolved:
        situation.status = "active"
        situation.resolved_at = None
    else:
        situation.status = "resolved"
        if situation.resolved_at is None:
            situation.resolved_at = utcnow()
    if not payload.skip_feedback:
        if payload.helpfulness_rating is not None:
            situation.helpfulness_rating = payload.helpfulness_rating
        if payload.resolution_outcome is not None:
            situation.resolution_outcome = cleaned_outcome
        if payload.resolution_feedback is not None:
            situation.resolution_feedback = payload.resolution_feedback.strip() or None
        if payload.resolution_mood is not None:
            situation.resolution_mood = payload.resolution_mood.strip() or None
    db.commit()
    return serialize_situation_detail(get_owned_situation(db, user, situation.id))


def delete_situation(db: Session, user: User, situation_id: uuid.UUID) -> None:
    """Delete an owned situation and cascade all dependent records."""
    situation = get_owned_situation(db, user, situation_id)
    db.delete(situation)
    db.commit()
    logger.info("Deleted situation id=%s for user id=%s", situation_id, user.id)


def upsert_situation_context(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: SituationContextUpsert,
) -> SituationContext:
    """Create or update the 1-to-1 SituationContext for an owned situation."""
    situation = get_owned_situation(db, user, situation_id)
    if situation.context is None:
        context = SituationContext(
            situation_id=situation.id,
            available_resources=payload.available_resources,
            constraints=payload.constraints,
            clarification_answers=payload.clarification_answers,
            deadline=payload.deadline,
        )
        db.add(context)
    else:
        context = situation.context
        context.available_resources = payload.available_resources
        context.constraints = payload.constraints
        context.clarification_answers = payload.clarification_answers
        context.deadline = payload.deadline
    db.commit()
    db.refresh(context)
    return context


def _get_latest_plan_entity(situation: Situation) -> RecoveryPlan | None:
    if not situation.plans:
        return None
    latest = max(situation.plans, key=lambda p: p.version)
    _sort_plan_actions(latest)
    return latest


def get_latest_plan(db: Session, user: User, situation_id: uuid.UUID) -> RecoveryPlanRead:
    """Return the latest recovery plan for an owned situation."""
    situation = get_owned_situation(db, user, situation_id)
    latest = _get_latest_plan_entity(situation)
    if latest is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No recovery plan exists for this situation yet.",
        )
    return RecoveryPlanRead.model_validate(latest)


def generate_ai_plan(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    ai_service: RecoveryAIService,
    additional_notes: str | None = None,
) -> RecoveryPlanRead:
    """Invoke the AI/RAG service to generate and persist a recovery plan atomically."""
    situation = get_owned_situation(db, user, situation_id)
    user_id = user.id
    with _keyed_single_flight("generate_plan", user_id, situation_id):
        db.rollback()
        fresh_user = db.get(User, user_id) or user
        situation = get_owned_situation(db, fresh_user, situation_id)
        existing_ai_plan = next(
            (p for p in situation.plans if p.summary != "Manual recovery checklist"),
            None,
        )
        if existing_ai_plan is not None:
            return get_latest_plan(db, fresh_user, situation.id)

        generated = ai_service.generate_plan(
            situation=situation,
            context=situation.context,
            additional_notes=additional_notes,
        )

        next_version = max((p.version for p in situation.plans), default=0) + 1
        try:
            plan = RecoveryPlan(
                situation_id=situation.id,
                version=next_version,
                title=generated.title,
                summary=generated.summary.strip(),
                explanation=generated.explanation,
                sources=list(generated.sources),
            )
            db.add(plan)
            db.flush()

            for idx, spec in enumerate(generated.actions):
                db.add(
                    Action(
                        plan_id=plan.id,
                        title=spec.title.strip(),
                        description=spec.description.strip(),
                        priority=spec.priority.strip(),
                        status="pending",
                        position=spec.position if spec.position >= 0 else idx,
                        sources=list(spec.sources),
                    )
                )

            db.commit()
        except IntegrityError:
            db.rollback()
            return get_latest_plan(db, fresh_user, situation_id)
        except Exception:
            db.rollback()
            raise

        return get_latest_plan(db, fresh_user, situation_id)


def replan_with_ai(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: ReplanRequest,
    ai_service: RecoveryAIService,
) -> RecoveryPlanRead:
    """Invoke the AI/RAG service to create a new plan version preserving completed actions."""
    user_id = user.id
    get_owned_situation(db, user, situation_id)
    with _keyed_single_flight("replan", user_id, situation_id):
        db.rollback()
        fresh_user = db.get(User, user_id) or user
        situation = get_owned_situation(db, fresh_user, situation_id)
        current_plan = _get_latest_plan_entity(situation)
        replan_kwargs: dict[str, Any] = {
            "situation": situation,
            "context": situation.context,
            "current_plan": current_plan,
            "reason": payload.reason,
            "new_constraints": payload.new_constraints,
            "additional_notes": payload.additional_notes,
        }
        if payload.user_feedback is not None:
            replan_kwargs["user_feedback"] = payload.user_feedback
        generated = ai_service.replan(**replan_kwargs)

        next_version = max((p.version for p in situation.plans), default=0) + 1
        try:
            situation.status = "active"
            situation.resolved_at = None
            new_plan = RecoveryPlan(
                situation_id=situation.id,
                version=next_version,
                title=generated.title,
                summary=generated.summary.strip(),
                explanation=generated.explanation,
                sources=list(generated.sources),
            )
            db.add(new_plan)
            db.flush()

            position_cursor = 0
            if current_plan is not None:
                for completed in current_plan.actions:
                    if completed.status == "completed":
                        db.add(
                            Action(
                                plan_id=new_plan.id,
                                title=completed.title,
                                description=completed.description,
                                priority=completed.priority,
                                status="completed",
                                position=position_cursor,
                                was_helpful=completed.was_helpful,
                                outcome_note=completed.outcome_note,
                                completed_at=completed.completed_at or utcnow(),
                                sources=list(completed.sources),
                            )
                        )
                        position_cursor += 1

            for spec in generated.actions:
                db.add(
                    Action(
                        plan_id=new_plan.id,
                        title=spec.title.strip(),
                        description=spec.description.strip(),
                        priority=spec.priority.strip(),
                        status="pending",
                        position=position_cursor,
                        sources=list(spec.sources),
                    )
                )
                position_cursor += 1

            db.commit()
        except Exception:
            db.rollback()
            raise

        return get_latest_plan(db, fresh_user, situation.id)


def ask_follow_up(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    question: str,
    ai_service: RecoveryAIService,
) -> FollowUpResponse:
    """Answer a follow-up question via AI/RAG without mutating plans or actions."""
    situation = get_owned_situation(db, user, situation_id)
    latest_plan = _get_latest_plan_entity(situation)
    result = ai_service.follow_up(
        situation=situation,
        context=situation.context,
        latest_plan=latest_plan,
        question=question.strip(),
    )
    return FollowUpResponse(
        answer=result.answer,
        sources=[SourceReference.model_validate(item) for item in result.sources],
    )


def _persist_payload_fingerprint(payload: PersistPlanRequest) -> str:
    raw = f"{payload.situation_id or 'new'}::{payload.description.strip()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _find_idempotent_situation(
    db: Session,
    user_id: uuid.UUID,
    idempotency_key: str,
) -> Situation | None:
    stmt = (
        select(Situation)
        .join(SituationContext, SituationContext.situation_id == Situation.id)
        .where(Situation.user_id == user_id)
        .options(
            selectinload(Situation.context),
            selectinload(Situation.plans)
            .selectinload(RecoveryPlan.actions)
            .selectinload(Action.events),
            selectinload(Situation.check_ins),
        )
    )
    for existing in db.scalars(stmt).all():
        answers = existing.context.clarification_answers if existing.context else {}
        if answers.get("_idempotency_key") == idempotency_key:
            return existing
        if idempotency_key in answers.get("_plan_idempotency_keys", []):
            return existing
    return None


def _assert_matching_persist_fingerprint(
    existing: Situation,
    clean_key: str,
    fingerprint: str,
) -> None:
    answers = existing.context.clarification_answers if existing.context else {}
    if answers.get("_idempotency_key") == clean_key:
        stored_fp = answers.get("_idempotency_fingerprint")
        if stored_fp is not None and stored_fp != fingerprint:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "idempotency_key_conflict",
                    "message": "Idempotency key was already used with different situation content.",
                },
            )
    plan_fps = answers.get("_plan_idempotency_fingerprints", {})
    if clean_key in plan_fps and plan_fps[clean_key] != fingerprint:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "idempotency_key_conflict",
                "message": "Idempotency key was already used with different plan content.",
            },
        )


def _aggregate_action_source_dicts(action_inputs: list[Any]) -> list[dict[str, Any]]:
    aggregated: list[dict[str, Any]] = []
    seen: set[tuple[str | None, str | None, str]] = set()
    for action in action_inputs:
        for src in action.sources:
            src_dict = src.model_dump(exclude_none=True)
            key = (src_dict.get("source_id"), src_dict.get("url"), src_dict["title"])
            if key not in seen:
                seen.add(key)
                aggregated.append(src_dict)
    return aggregated


def _persist_streamed_plan_locked(
    db: Session,
    user: User,
    payload: PersistPlanRequest,
    clean_key: str | None,
    fingerprint: str,
) -> SituationDetail:
    if clean_key:
        existing = _find_idempotent_situation(db, user.id, clean_key)
        if existing is not None:
            if payload.situation_id is not None and existing.id != payload.situation_id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "idempotency_key_conflict",
                        "message": "Idempotency key was already used for a different situation.",
                    },
                )
            _assert_matching_persist_fingerprint(existing, clean_key, fingerprint)
            return serialize_situation_detail(existing)

    plan_title = (payload.plan_title or payload.title or "").strip() or None
    sit_title = (
        (payload.title or payload.plan_title or payload.description.strip()[:80]).strip()
    )
    summary = payload.summary.strip() or plan_title or sit_title
    explanation = payload.explanation.strip() if payload.explanation else None
    plan_sources = (
        [src.model_dump(exclude_none=True) for src in payload.sources]
        if payload.sources
        else _aggregate_action_source_dicts(payload.actions)
    )

    if payload.situation_id is not None:
        situation = get_owned_situation(db, user, payload.situation_id)
        if clean_key:
            ctx_answers = situation.context.clarification_answers if situation.context else {}
            if (
                ctx_answers.get("_idempotency_key") == clean_key
                or clean_key in ctx_answers.get("_plan_idempotency_keys", [])
            ):
                _assert_matching_persist_fingerprint(situation, clean_key, fingerprint)
                return serialize_situation_detail(situation)

    try:
        if payload.situation_id is None:
            situation = Situation(
                user_id=user.id,
                title=sit_title,
                description=payload.description.strip(),
                category=payload.category.strip(),
                urgency=payload.urgency.strip(),
                status="active",
            )
            db.add(situation)
            db.flush()

            ctx_answers = dict(payload.context.clarification_answers) if payload.context else {}
            if clean_key:
                ctx_answers["_idempotency_key"] = clean_key
                ctx_answers["_idempotency_fingerprint"] = fingerprint

            db.add(
                SituationContext(
                    situation_id=situation.id,
                    available_resources=payload.context.available_resources if payload.context else [],
                    constraints=payload.context.constraints if payload.context else [],
                    clarification_answers=ctx_answers,
                    deadline=payload.context.deadline if payload.context else None,
                )
            )
            next_version = 1
        else:
            if clean_key or payload.context is not None:
                if situation.context is None:
                    ctx_answers = (
                        dict(payload.context.clarification_answers) if payload.context else {}
                    )
                    if clean_key:
                        ctx_answers["_plan_idempotency_keys"] = [clean_key]
                        ctx_answers["_plan_idempotency_fingerprints"] = {clean_key: fingerprint}
                    db.add(
                        SituationContext(
                            situation_id=situation.id,
                            available_resources=(
                                payload.context.available_resources if payload.context else []
                            ),
                            constraints=payload.context.constraints if payload.context else [],
                            clarification_answers=ctx_answers,
                            deadline=payload.context.deadline if payload.context else None,
                        )
                    )
                else:
                    merged_answers = dict(situation.context.clarification_answers)
                    if payload.context is not None:
                        merged_answers.update(payload.context.clarification_answers)
                        situation.context.available_resources = payload.context.available_resources
                        situation.context.constraints = payload.context.constraints
                        situation.context.deadline = payload.context.deadline
                    if clean_key:
                        keys = list(merged_answers.get("_plan_idempotency_keys", []))
                        if clean_key not in keys:
                            keys.append(clean_key)
                        merged_answers["_plan_idempotency_keys"] = keys
                        fps = dict(merged_answers.get("_plan_idempotency_fingerprints", {}))
                        fps[clean_key] = fingerprint
                        merged_answers["_plan_idempotency_fingerprints"] = fps
                    situation.context.clarification_answers = merged_answers

            next_version = max((p.version for p in situation.plans), default=0) + 1

        plan = RecoveryPlan(
            situation_id=situation.id,
            version=next_version,
            title=plan_title,
            summary=summary,
            explanation=explanation,
            sources=plan_sources,
        )
        db.add(plan)
        db.flush()

        for idx, item in enumerate(payload.actions):
            pos = item.position if item.position is not None else idx
            db.add(
                Action(
                    plan_id=plan.id,
                    title=item.title.strip(),
                    description=item.description.strip(),
                    priority=item.priority.strip(),
                    status="pending",
                    position=pos,
                    sources=[src.model_dump(exclude_none=True) for src in item.sources],
                )
            )

        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info("Atomically persisted plan v%s for situation id=%s", next_version, situation.id)
    return serialize_situation_detail(get_owned_situation(db, user, situation.id))


def persist_streamed_plan(
    db: Session,
    user: User,
    payload: PersistPlanRequest,
) -> SituationDetail:
    """Persist situation, context, plan, and all actions in one atomic DB transaction."""
    clean_key = payload.idempotency_key.strip() if payload.idempotency_key else None
    fingerprint = _persist_payload_fingerprint(payload)
    if clean_key is None:
        return _persist_streamed_plan_locked(db, user, payload, None, fingerprint)

    user_id = user.id
    with _keyed_single_flight("persist_plan", user_id, clean_key):
        db.rollback()
        fresh_user = db.get(User, user_id) or user
        return _persist_streamed_plan_locked(db, fresh_user, payload, clean_key, fingerprint)


def create_manual_action(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: ActionCreate,
) -> Action:
    """Add a manual action item to the situation's latest plan (creating v1 if needed)."""
    situation = get_owned_situation(db, user, situation_id)
    plan = _get_latest_plan_entity(situation)
    if plan is None:
        plan = RecoveryPlan(
            situation_id=situation.id,
            version=1,
            summary="Manual recovery checklist",
        )
        db.add(plan)
        db.flush()
        next_pos = 0
    else:
        next_pos = max((a.position for a in plan.actions), default=-1) + 1

    action = Action(
        plan_id=plan.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        priority=payload.priority.strip(),
        status="pending",
        position=payload.position if payload.position is not None else next_pos,
        sources=[src.model_dump(exclude_none=True) for src in payload.sources],
    )
    db.add(action)
    db.commit()
    db.refresh(action)
    return action


def _get_owned_action(db: Session, user: User, action_id: uuid.UUID) -> Action:
    stmt = (
        select(Action)
        .join(RecoveryPlan, Action.plan_id == RecoveryPlan.id)
        .join(Situation, RecoveryPlan.situation_id == Situation.id)
        .where(Action.id == action_id, Situation.user_id == user.id)
        .options(selectinload(Action.events))
    )
    action = db.scalar(stmt)
    if action is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Action not found.",
        )
    return action


def update_action(
    db: Session,
    user: User,
    action_id: uuid.UUID,
    payload: ActionUpdate,
) -> Action:
    """Update an action item, recording status transitions in action_events."""
    action = _get_owned_action(db, user, action_id)

    if payload.title is not None:
        action.title = payload.title.strip()
    if payload.description is not None:
        action.description = payload.description.strip()
    if payload.priority is not None:
        action.priority = payload.priority.strip()
    if payload.position is not None:
        action.position = payload.position

    if payload.status is not None and payload.status != action.status:
        previous_status = action.status
        new_status = payload.status
        action.status = new_status
        if new_status == "completed":
            action.completed_at = utcnow()
        else:
            action.completed_at = None

        if (
            previous_status == "blocked"
            and action.blocked_reason
            and new_status in ("failed", "skipped")
            and action.outcome_note is None
            and payload.outcome_note is None
        ):
            # Preserve prior failure/blocker context when reclassifying a blocked step.
            action.outcome_note = action.blocked_reason

        if new_status not in ("blocked", "failed", "skipped") and payload.blocked_reason is None:
            action.blocked_reason = None

        db.add(
            ActionEvent(
                action_id=action.id,
                previous_status=previous_status,
                new_status=new_status,
            )
        )

    if payload.blocked_reason is not None:
        action.blocked_reason = payload.blocked_reason.strip() or None
    if payload.was_helpful is not None:
        action.was_helpful = payload.was_helpful
    if payload.outcome_note is not None:
        action.outcome_note = payload.outcome_note
    if payload.sources is not None:
        action.sources = [src.model_dump(exclude_none=True) for src in payload.sources]

    db.commit()
    refreshed = _get_owned_action(db, user, action.id)
    refreshed.events.sort(key=lambda ev: ev.created_at, reverse=True)
    return refreshed


def delete_action(db: Session, user: User, action_id: uuid.UUID) -> None:
    """Delete an action item owned by the current user."""
    action = _get_owned_action(db, user, action_id)
    db.delete(action)
    db.commit()


def create_check_in(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: CheckInCreate,
) -> CheckIn:
    """Create an emotional check-in for an owned situation."""
    situation = get_owned_situation(db, user, situation_id)
    check_in = CheckIn(
        situation_id=situation.id,
        mood=payload.mood.strip(),
        optional_feedback=payload.optional_feedback.strip() if payload.optional_feedback else None,
    )
    db.add(check_in)
    db.commit()
    db.refresh(check_in)
    return check_in


def list_check_ins(db: Session, user: User, situation_id: uuid.UUID) -> list[CheckIn]:
    """List emotional check-ins for an owned situation, newest first."""
    situation = get_owned_situation(db, user, situation_id)
    return sorted(situation.check_ins, key=lambda c: c.created_at, reverse=True)


def _resolve_message_cursor(
    db: Session,
    situation_id: uuid.UUID,
    raw_cursor: str,
) -> tuple[datetime, uuid.UUID | None]:
    cleaned = raw_cursor.strip()
    try:
        msg_id = uuid.UUID(cleaned)
    except ValueError:
        msg_id = None

    if msg_id is not None:
        msg = db.scalar(
            select(ConversationMessage).where(
                ConversationMessage.id == msg_id,
                ConversationMessage.situation_id == situation_id,
            )
        )
        if msg is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Cursor message not found for this situation.",
            )
        return msg.created_at, msg.id

    try:
        parsed_dt = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid cursor format; expected message UUID or ISO-8601 timestamp.",
        ) from exc

    if parsed_dt.tzinfo is None:
        parsed_dt = parsed_dt.replace(tzinfo=timezone.utc)
    return parsed_dt, None


def list_conversation_messages(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    *,
    limit: int = 50,
    after: str | None = None,
    before: str | None = None,
) -> list[ConversationMessage]:
    """Return chronological conversation messages for an owned situation."""
    get_owned_situation(db, user, situation_id)
    stmt = select(ConversationMessage).where(ConversationMessage.situation_id == situation_id)

    if after:
        after_dt, after_id = _resolve_message_cursor(db, situation_id, after)
        if after_id is not None:
            stmt = stmt.where(
                or_(
                    ConversationMessage.created_at > after_dt,
                    and_(
                        ConversationMessage.created_at == after_dt,
                        ConversationMessage.id > after_id,
                    ),
                )
            )
        else:
            stmt = stmt.where(ConversationMessage.created_at > after_dt)

    if before:
        before_dt, before_id = _resolve_message_cursor(db, situation_id, before)
        if before_id is not None:
            stmt = stmt.where(
                or_(
                    ConversationMessage.created_at < before_dt,
                    and_(
                        ConversationMessage.created_at == before_dt,
                        ConversationMessage.id < before_id,
                    ),
                )
            )
        else:
            stmt = stmt.where(ConversationMessage.created_at < before_dt)

    stmt = stmt.order_by(ConversationMessage.created_at.asc(), ConversationMessage.id.asc()).limit(
        max(1, min(limit, 100))
    )
    return list(db.scalars(stmt).all())


def _find_turn_messages_by_key(
    db: Session,
    situation_id: uuid.UUID,
    idempotency_key: str,
) -> tuple[ConversationMessage | None, ConversationMessage | None]:
    rows = list(
        db.scalars(
            select(ConversationMessage).where(
                ConversationMessage.situation_id == situation_id,
                ConversationMessage.idempotency_key == idempotency_key,
            )
        ).all()
    )
    user_msg = next((r for r in rows if r.role == "user"), None)
    assistant_msg = next((r for r in rows if r.role == "assistant"), None)
    return user_msg, assistant_msg


def _assert_matching_turn_content(
    existing_user: ConversationMessage | None,
    expected_content: str,
) -> None:
    if existing_user is not None and existing_user.content != expected_content:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "idempotency_key_conflict",
                "message": "Idempotency key was already used with different message content.",
            },
        )


def send_conversation_message(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: ConversationMessageCreate,
    ai_service: RecoveryAIService,
) -> ConversationTurnResponse:
    """Persist a conversation turn using three-phase non-holding transactions.

    Phase A (short DB txn): verify ownership, check idempotency, persist user turn, commit & release.
    Phase B (no open DB txn): invoke AI/RAG provider using snapshotted context/history.
    Phase C (short DB txn): persist assistant turn (safe against concurrent retries) & commit.
    """
    effective_key = payload.idempotency_key or payload.client_turn_id

    # --- Phase A: Ownership, Idempotency Check & User Message Persistence ---
    situation = get_owned_situation(db, user, situation_id)
    if payload.milestone_action_id is not None:
        milestone_ok = db.scalar(
            select(Action.id)
            .join(RecoveryPlan, Action.plan_id == RecoveryPlan.id)
            .where(
                Action.id == payload.milestone_action_id,
                RecoveryPlan.situation_id == situation.id,
            )
        )
        if milestone_ok is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Milestone action not found for this situation.",
            )

    latest_plan = _get_latest_plan_entity(situation)
    latest_plan_id = latest_plan.id if latest_plan is not None else None

    user_msg: ConversationMessage | None = None
    if effective_key is not None:
        existing_user, existing_assistant = _find_turn_messages_by_key(
            db, situation.id, effective_key
        )
        _assert_matching_turn_content(existing_user, payload.content)
        if existing_assistant is not None:
            if existing_user is None:
                existing_user = ConversationMessage(
                    id=existing_assistant.id,
                    situation_id=situation.id,
                    plan_id=latest_plan_id,
                    milestone_action_id=payload.milestone_action_id,
                    role="user",
                    content=payload.content,
                    language_code=payload.language_code,
                    sources=[],
                    created_at=existing_assistant.created_at,
                )
            return ConversationTurnResponse(
                user_message=ConversationMessageRead.model_validate(existing_user),
                assistant_message=ConversationMessageRead.model_validate(existing_assistant),
                idempotent_replay=True,
            )
        user_msg = existing_user

    if user_msg is None:
        user_msg = ConversationMessage(
            situation_id=situation.id,
            plan_id=latest_plan_id,
            milestone_action_id=payload.milestone_action_id,
            role="user",
            content=payload.content,
            language_code=payload.language_code,
            sources=[],
            idempotency_key=effective_key,
            client_turn_id=payload.client_turn_id,
        )
        db.add(user_msg)
        try:
            db.commit()
            db.refresh(user_msg)
        except IntegrityError:
            db.rollback()
            if effective_key is None:
                raise
            existing_user, existing_assistant = _find_turn_messages_by_key(
                db, situation.id, effective_key
            )
            _assert_matching_turn_content(existing_user, payload.content)
            if existing_assistant is not None and existing_user is not None:
                return ConversationTurnResponse(
                    user_message=ConversationMessageRead.model_validate(existing_user),
                    assistant_message=ConversationMessageRead.model_validate(existing_assistant),
                    idempotent_replay=True,
                )
            if existing_user is None:
                raise
            user_msg = existing_user

    # Snapshot read-only inputs for Phase B before closing/releasing DB transaction.
    user_msg_read = ConversationMessageRead.model_validate(user_msg)
    title_clean = situation.title.strip()
    desc_clean = situation.description.strip()
    situation_text = (
        f"{title_clean}: {desc_clean}"
        if title_clean and title_clean.lower() not in desc_clean.lower()
        else (desc_clean or title_clean)
    )

    recent_rows = list(
        db.scalars(
            select(ConversationMessage)
            .where(
                ConversationMessage.situation_id == situation.id,
                ConversationMessage.id != user_msg.id,
            )
            .order_by(ConversationMessage.created_at.desc(), ConversationMessage.id.desc())
            .limit(12)
        ).all()
    )
    recent_rows.reverse()
    history_payload = [{"role": row.role, "content": row.content} for row in recent_rows]

    current_plan_dict: dict[str, Any] | None = None
    completed_actions: list[str] = []
    blocked_actions: list[str] = []
    if latest_plan is not None:
        current_plan_dict = {
            "id": str(latest_plan.id),
            "version": latest_plan.version,
            "summary": latest_plan.summary,
            "actions": [
                {"id": str(a.id), "title": a.title, "status": a.status}
                for a in latest_plan.actions
            ],
        }
        completed_actions = [a.title for a in latest_plan.actions if a.status == "completed"]
        blocked_actions = [a.title for a in latest_plan.actions if a.status == "blocked"]

    constraints: list[str] = []
    if situation.context is not None and isinstance(situation.context.constraints, list):
        constraints = [str(c).strip() for c in situation.context.constraints if str(c).strip()]

    language = (payload.language_code or "en").strip() or "en"
    milestone_action_id = payload.milestone_action_id
    req_language_code = payload.language_code
    req_client_turn_id = payload.client_turn_id

    # End Phase A DB transaction and release connection prior to AI network I/O.
    db.commit()
    db.close()

    with _turn_single_flight(situation_id, effective_key):
        if effective_key is not None:
            _, existing_assistant = _find_turn_messages_by_key(db, situation_id, effective_key)
            if existing_assistant is not None:
                assistant_read = ConversationMessageRead.model_validate(existing_assistant)
                db.commit()
                db.close()
                return ConversationTurnResponse(
                    user_message=user_msg_read,
                    assistant_message=assistant_read,
                    idempotent_replay=True,
                )
            db.commit()
            db.close()

        # --- Phase B: External AI/RAG Call (Zero Open DB Transaction) ---
        turn_output = ai_service.converse(
            situation_text=situation_text,
            latest_message=user_msg_read.content,
            history=history_payload,
            current_plan=current_plan_dict,
            completed_actions=completed_actions,
            blocked_actions=blocked_actions,
            constraints=constraints,
            language=language,
        )

        # --- Phase C: Short DB Transaction for Authoritative Assistant Message ---
        metadata_json: dict[str, Any] = {
            "acknowledgment": turn_output.acknowledgment,
            "clarification": turn_output.clarification,
            "suggested_next_milestone": turn_output.suggested_next_milestone,
            "plan_update_recommended": turn_output.plan_update_recommended,
            "resolution_confirmation_requested": turn_output.resolution_confirmation_requested,
            "category": turn_output.category,
            "urgency": turn_output.urgency,
            "safety_concern": turn_output.safety_concern,
        }
        assistant_msg = ConversationMessage(
            situation_id=situation_id,
            plan_id=latest_plan_id,
            milestone_action_id=milestone_action_id,
            role="assistant",
            content=turn_output.content,
            language_code=turn_output.language_code or req_language_code,
            sources=list(turn_output.sources),
            idempotency_key=effective_key,
            client_turn_id=req_client_turn_id,
            metadata_json=metadata_json,
        )
        db.add(assistant_msg)
        try:
            db.commit()
            db.refresh(assistant_msg)
        except IntegrityError:
            db.rollback()
            if effective_key is None:
                raise
            _, winner = _find_turn_messages_by_key(db, situation_id, effective_key)
            if winner is None:
                raise
            return ConversationTurnResponse(
                user_message=user_msg_read,
                assistant_message=ConversationMessageRead.model_validate(winner),
                idempotent_replay=True,
            )

        return ConversationTurnResponse(
            user_message=user_msg_read,
            assistant_message=ConversationMessageRead.model_validate(assistant_msg),
            idempotent_replay=False,
        )


def get_dashboard_summary(db: Session, user: User) -> DashboardResponse:
    """Compute progress metrics and recovery history across all user situations."""
    stmt = (
        select(Situation)
        .where(Situation.user_id == user.id)
        .options(
            selectinload(Situation.plans).selectinload(RecoveryPlan.actions),
            selectinload(Situation.check_ins),
        )
        .order_by(Situation.updated_at.desc())
    )
    situations = list(db.scalars(stmt).all())

    active_count = sum(1 for s in situations if s.status == "active")
    resolved_count = sum(1 for s in situations if s.status == "resolved")
    archived_count = sum(1 for s in situations if s.status == "archived")

    total_actions = 0
    completed_actions = 0
    in_progress_actions = 0
    pending_actions = 0
    blocked_actions = 0
    skipped_actions = 0
    history: list[DashboardSituationProgress] = []

    for situation in situations:
        latest_plan = max(situation.plans, key=lambda p: p.version) if situation.plans else None
        plan_actions = latest_plan.actions if latest_plan is not None else []
        sit_total = len(plan_actions)
        sit_completed = sum(1 for a in plan_actions if a.status == "completed")

        total_actions += sit_total
        completed_actions += sit_completed
        in_progress_actions += sum(1 for a in plan_actions if a.status == "in_progress")
        pending_actions += sum(1 for a in plan_actions if a.status == "pending")
        blocked_actions += sum(1 for a in plan_actions if a.status == "blocked")
        skipped_actions += sum(1 for a in plan_actions if a.status == "skipped")

        sit_progress = round((sit_completed / sit_total) * 100.0, 1) if sit_total > 0 else 0.0
        latest_check_in = (
            max(situation.check_ins, key=lambda c: c.created_at) if situation.check_ins else None
        )
        history.append(
            DashboardSituationProgress(
                id=situation.id,
                title=situation.title,
                category=situation.category,
                urgency=situation.urgency,
                status=situation.status,
                latest_plan_version=latest_plan.version if latest_plan is not None else None,
                total_actions=sit_total,
                completed_actions=sit_completed,
                progress_percentage=sit_progress,
                latest_mood=latest_check_in.mood if latest_check_in is not None else None,
                updated_at=situation.updated_at,
            )
        )

    overall_progress = (
        round((completed_actions / total_actions) * 100.0, 1) if total_actions > 0 else 0.0
    )

    return DashboardResponse(
        total_situations=len(situations),
        active_situations=active_count,
        resolved_situations=resolved_count,
        archived_situations=archived_count,
        total_actions=total_actions,
        completed_actions=completed_actions,
        in_progress_actions=in_progress_actions,
        pending_actions=pending_actions,
        blocked_actions=blocked_actions,
        skipped_actions=skipped_actions,
        overall_progress_percentage=overall_progress,
        recovery_history=history,
    )
