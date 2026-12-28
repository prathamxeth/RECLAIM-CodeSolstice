import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.recovery import ActionItem, EmotionalCheckIn, RecoveryPlan, SourceReference
from app.models.situation import DEFAULT_SAFETY_DISCLAIMER, Situation
from app.models.user import User
from app.schemas.recovery import (
    AssessSituationRequest,
    ActionItemUpdate,
    CheckInCreate,
    ReplanSituationRequest,
    SituationCreate,
    SituationDetail,
    SituationUpdate,
)
from app.services.auth_service import get_or_create_demo_user
from app.services.recovery_ai_adapter import RecoveryAIAdapter, get_recovery_ai_adapter


def _situation_query(situation_id: uuid.UUID):
    return (
        select(Situation)
        .where(Situation.id == situation_id)
        .options(
            selectinload(Situation.plans).selectinload(RecoveryPlan.actions),
            selectinload(Situation.checkins),
            selectinload(Situation.sources),
        )
    )


def get_owned_situation(db: Session, user: User, situation_id: uuid.UUID) -> Situation:
    """Load a situation with nested relations, enforcing user ownership."""
    situation = db.scalar(_situation_query(situation_id))
    if situation is None or situation.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Situation not found.",
        )
    return situation


def serialize_situation_detail(situation: Situation) -> SituationDetail:
    """Build SituationDetail with active_plan separated for convenient frontend rendering."""
    ordered_plans = sorted(situation.plans, key=lambda plan: plan.version, reverse=True)
    for plan in ordered_plans:
        plan.actions.sort(key=lambda item: item.order_index)
    active_plan = next((plan for plan in ordered_plans if plan.is_active), None)
    if active_plan is None and ordered_plans:
        active_plan = ordered_plans[0]

    detail = SituationDetail.model_validate(situation)
    detail.active_plan = active_plan
    return detail


def create_situation(
    db: Session,
    user: User,
    payload: SituationCreate,
    adapter: RecoveryAIAdapter,
) -> SituationDetail:
    """Persist a new crisis intake record and generate initial contextual questions."""
    title = (payload.title or "").strip() or adapter.default_title(
        payload.scenario, payload.description
    )
    questions = adapter.get_contextual_questions(
        payload.scenario, payload.description, payload.available_resources
    )
    situation = Situation(
        user_id=user.id,
        scenario=payload.scenario,
        title=title,
        description=payload.description.strip(),
        available_resources=payload.available_resources.strip(),
        status="intake",
        contextual_questions=questions,
        safety_disclaimer=DEFAULT_SAFETY_DISCLAIMER,
    )
    db.add(situation)
    db.commit()
    loaded = get_owned_situation(db, user, situation.id)
    return serialize_situation_detail(loaded)


def list_situations(
    db: Session, user: User, status_filter: str | None = None
) -> list[Situation]:
    """Return all situations owned by the user, newest first."""
    stmt = select(Situation).where(Situation.user_id == user.id)
    if status_filter:
        stmt = stmt.where(Situation.status == status_filter)
    stmt = stmt.order_by(Situation.created_at.desc())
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
    if payload.status is not None:
        situation.status = payload.status
    if payload.available_resources is not None:
        situation.available_resources = payload.available_resources.strip()
    db.commit()
    return serialize_situation_detail(get_owned_situation(db, user, situation.id))


def assess_situation(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: AssessSituationRequest,
    adapter: RecoveryAIAdapter,
) -> SituationDetail:
    """Run assessment analysis and generate the active recovery plan + source references."""
    situation = get_owned_situation(db, user, situation_id)
    merged_answers = {**situation.contextual_answers, **payload.answers}
    result = adapter.assess_and_plan(
        scenario=situation.scenario,
        description=situation.description,
        available_resources=situation.available_resources,
        answers=merged_answers,
        focus_mode_override=payload.focus_mode,
    )

    next_version = max((plan.version for plan in situation.plans), default=0) + 1
    for existing_plan in situation.plans:
        existing_plan.is_active = False

    situation.contextual_answers = merged_answers
    situation.assessment_summary = result.assessment_summary
    situation.practical_concerns = result.practical_concerns
    situation.potential_consequences = result.potential_consequences
    situation.safety_disclaimer = result.safety_disclaimer
    situation.status = "active"

    plan = RecoveryPlan(
        situation_id=situation.id,
        version=next_version,
        focus_mode=result.focus_mode,
        summary=result.plan_summary,
        is_active=True,
    )
    db.add(plan)
    db.flush()

    for spec in result.actions:
        db.add(
            ActionItem(
                plan_id=plan.id,
                title=spec.title,
                description=spec.description,
                priority=spec.priority,
                order_index=spec.order_index,
                status="pending",
            )
        )

    for src in result.sources:
        db.add(
            SourceReference(
                situation_id=situation.id,
                plan_id=plan.id,
                title=src.title,
                source_name=src.source_name,
                url_or_ref=src.url_or_ref,
                excerpt=src.excerpt,
                relevance_score=src.relevance_score,
            )
        )

    db.commit()
    return serialize_situation_detail(get_owned_situation(db, user, situation.id))


def replan_situation(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: ReplanSituationRequest,
    adapter: RecoveryAIAdapter,
) -> SituationDetail:
    """Adapt the recovery checklist when circumstances change, creating a new plan version."""
    situation = get_owned_situation(db, user, situation_id)
    active_plan = next((p for p in situation.plans if p.is_active), None)
    completed_titles = (
        [item.title for item in active_plan.actions if item.status == "done"]
        if active_plan is not None
        else []
    )
    next_version = max((plan.version for plan in situation.plans), default=0) + 1
    for existing_plan in situation.plans:
        existing_plan.is_active = False

    adapted = adapter.replan(
        scenario=situation.scenario,
        description=situation.description,
        available_resources=situation.available_resources,
        reason=payload.reason,
        new_context=payload.new_context,
        completed_titles=completed_titles,
        focus_mode_override=payload.focus_mode,
    )

    new_plan = RecoveryPlan(
        situation_id=situation.id,
        version=next_version,
        focus_mode=adapted.focus_mode,
        summary=adapted.plan_summary,
        replan_reason=payload.reason.strip(),
        is_active=True,
    )
    db.add(new_plan)
    db.flush()

    for spec in adapted.actions:
        db.add(
            ActionItem(
                plan_id=new_plan.id,
                title=spec.title,
                description=spec.description,
                priority=spec.priority,
                order_index=spec.order_index,
                status="pending",
            )
        )

    for src in adapted.sources:
        db.add(
            SourceReference(
                situation_id=situation.id,
                plan_id=new_plan.id,
                title=src.title,
                source_name=src.source_name,
                url_or_ref=src.url_or_ref,
                excerpt=src.excerpt,
                relevance_score=src.relevance_score,
            )
        )

    situation.status = "active"
    db.commit()
    return serialize_situation_detail(get_owned_situation(db, user, situation.id))


def update_action_item(
    db: Session,
    user: User,
    action_id: uuid.UUID,
    payload: ActionItemUpdate,
) -> ActionItem:
    """Update status, priority, or notes for an action item owned by the current user."""
    stmt = (
        select(ActionItem)
        .join(RecoveryPlan, ActionItem.plan_id == RecoveryPlan.id)
        .join(Situation, RecoveryPlan.situation_id == Situation.id)
        .where(ActionItem.id == action_id, Situation.user_id == user.id)
    )
    action = db.scalar(stmt)
    if action is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Action item not found.",
        )

    if payload.status is not None:
        action.status = payload.status
        action.completed_at = (
            datetime.now(timezone.utc) if payload.status == "done" else None
        )
    if payload.priority is not None:
        action.priority = payload.priority
    if payload.notes is not None:
        action.notes = payload.notes

    db.commit()
    db.refresh(action)
    return action


def create_checkin(
    db: Session,
    user: User,
    situation_id: uuid.UUID,
    payload: CheckInCreate,
) -> EmotionalCheckIn:
    """Record an emotional check-in for an owned situation."""
    situation = get_owned_situation(db, user, situation_id)
    checkin = EmotionalCheckIn(
        situation_id=situation.id,
        user_id=user.id,
        mood_score=payload.mood_score,
        feeling_label=payload.feeling_label.strip(),
        what_helped=payload.what_helped.strip() if payload.what_helped else None,
        reflection=payload.reflection.strip() if payload.reflection else None,
    )
    db.add(checkin)
    db.commit()
    db.refresh(checkin)
    return checkin


def list_checkins(
    db: Session, user: User, situation_id: uuid.UUID
) -> list[EmotionalCheckIn]:
    """List emotional check-ins for an owned situation, newest first."""
    situation = get_owned_situation(db, user, situation_id)
    return sorted(situation.checkins, key=lambda c: c.created_at, reverse=True)


def ensure_demo_seed_data(db: Session) -> User:
    """Idempotently ensure the demo user and sample scenarios exist."""
    demo_user = get_or_create_demo_user(db)
    existing = list_situations(db, demo_user)
    if existing:
        return demo_user

    adapter = get_recovery_ai_adapter()

    laptop_detail = create_situation(
        db=db,
        user=demo_user,
        payload=SituationCreate(
            scenario="laptop-crash",
            title="Laptop crashed before tonight's assignment deadline",
            description="My laptop froze and will not boot, and my final project report is due tonight at 11:59 PM.",
            available_resources="Smartphone, Google Drive account, campus computer lab access",
        ),
        adapter=adapter,
    )
    assessed_laptop = assess_situation(
        db=db,
        user=demo_user,
        situation_id=laptop_detail.id,
        payload=AssessSituationRequest(
            answers={
                "backup_device": "I can borrow a friend's laptop or walk to the campus lab.",
                "sync_locations": "Google Drive and a GitHub repo from yesterday evening.",
                "deadline_window": "Due tonight at 11:59 PM to Prof. Sharma.",
            },
            focus_mode="practical",
        ),
        adapter=adapter,
    )
    if assessed_laptop.active_plan and assessed_laptop.active_plan.actions:
        update_action_item(
            db=db,
            user=demo_user,
            action_id=assessed_laptop.active_plan.actions[0].id,
            payload=ActionItemUpdate(
                status="done",
                notes="Found yesterday's draft in Google Drive revision history.",
            ),
        )
    create_checkin(
        db=db,
        user=demo_user,
        situation_id=laptop_detail.id,
        payload=CheckInCreate(
            mood_score=3,
            feeling_label="focused",
            what_helped="Finding the Drive backup cut my panic in half.",
            reflection="Ready to finish the remaining sections on a lab PC.",
        ),
    )

    job_detail = create_situation(
        db=db,
        user=demo_user,
        payload=SituationCreate(
            scenario="job-loss",
            title="Unexpected layoff — figuring out today's first step",
            description="I lost my job this morning during a team restructuring. I feel overwhelmed and do not know what to handle first.",
            available_resources="2 months emergency savings, supportive sibling nearby, personal copy of resume",
        ),
        adapter=adapter,
    )
    assess_situation(
        db=db,
        user=demo_user,
        situation_id=job_detail.id,
        payload=AssessSituationRequest(
            answers={
                "immediate_concern": "Need emotional breathing room before tackling paperwork.",
                "support_network": "My sister is free to talk tonight.",
                "runway_docs": "HR promised the offboarding email by 5 PM.",
            },
            focus_mode="emotional",
        ),
        adapter=adapter,
    )
    create_checkin(
        db=db,
        user=demo_user,
        situation_id=job_detail.id,
        payload=CheckInCreate(
            mood_score=2,
            feeling_label="overwhelmed",
            what_helped="Breaking today down to just one small step.",
            reflection="Taking tonight to decompress and call my sister.",
        ),
    )
    return demo_user
