from dataclasses import dataclass
from typing import Any, Protocol

from app.models.situation import DEFAULT_SAFETY_DISCLAIMER


@dataclass(frozen=True)
class PlannedActionSpec:
    """Action item specification produced by an assessment or replanning adapter."""

    title: str
    description: str
    priority: str
    order_index: int


@dataclass(frozen=True)
class SourceRefSpec:
    """Source reference citation produced by RAG or fallback guidance."""

    title: str
    source_name: str
    url_or_ref: str
    excerpt: str
    relevance_score: float


@dataclass(frozen=True)
class AssessmentPlanOutput:
    """Combined assessment analysis, initial recovery plan, and source citations."""

    assessment_summary: str
    practical_concerns: list[str]
    potential_consequences: list[str]
    focus_mode: str
    plan_summary: str
    actions: list[PlannedActionSpec]
    sources: list[SourceRefSpec]
    safety_disclaimer: str = DEFAULT_SAFETY_DISCLAIMER


@dataclass(frozen=True)
class ReplanOutput:
    """Adapted recovery plan produced when user circumstances change."""

    focus_mode: str
    plan_summary: str
    actions: list[PlannedActionSpec]
    sources: list[SourceRefSpec]


class RecoveryAIAdapter(Protocol):
    """Contract between backend business logic and AI/RAG providers."""

    def default_title(self, scenario: str, description: str) -> str: ...

    def get_contextual_questions(
        self, scenario: str, description: str, available_resources: str
    ) -> list[dict[str, str]]: ...

    def assess_and_plan(
        self,
        scenario: str,
        description: str,
        available_resources: str,
        answers: dict[str, str],
        focus_mode_override: str | None = None,
    ) -> AssessmentPlanOutput: ...

    def replan(
        self,
        scenario: str,
        description: str,
        available_resources: str,
        reason: str,
        new_context: str,
        completed_titles: list[str],
        focus_mode_override: str | None = None,
    ) -> ReplanOutput: ...


_SCENARIO_TITLES: dict[str, str] = {
    "laptop-crash": "Laptop Crash Recovery",
    "job-loss": "Job Loss Stabilization",
    "lost-phone": "Lost Phone Account Recovery",
    "missed-transport": "Missed Transport Reroute",
    "something-else": "Personal Crisis Recovery",
}


class DeterministicRecoveryAdapter:
    """Deterministic fallback adapter used until live LLM/RAG is connected in app/ai/."""

    def default_title(self, scenario: str, description: str) -> str:
        base = _SCENARIO_TITLES.get(scenario, "Crisis Recovery Plan")
        snippet = " ".join(description.strip().split())
        if len(snippet) > 48:
            snippet = f"{snippet[:45].rstrip()}..."
        return f"{base}: {snippet}" if snippet else base

    def get_contextual_questions(
        self, scenario: str, description: str, available_resources: str
    ) -> list[dict[str, str]]:
        if scenario == "laptop-crash":
            return [
                {
                    "id": "backup_device",
                    "question": "Do you have access to another device (lab PC, friend's laptop, phone, or tablet)?",
                    "hint": "Helps determine whether you can resume work immediately from cloud copies.",
                },
                {
                    "id": "sync_locations",
                    "question": "Where might earlier drafts or files exist (Google Drive, OneDrive, GitHub, email, WhatsApp/Slack)?",
                    "hint": "Even partial versions reduce rework before a deadline.",
                },
                {
                    "id": "deadline_window",
                    "question": "When is your hard deadline and who receives the submission?",
                    "hint": "Clarifies whether an extension request should be sent in parallel.",
                },
            ]
        if scenario == "job-loss":
            return [
                {
                    "id": "immediate_concern",
                    "question": "What feels most urgent right now — emotional breathing room, immediate finances, or paperwork?",
                    "hint": "Keeps today's plan focused on one manageable step.",
                },
                {
                    "id": "support_network",
                    "question": "Who in your support network (family, close friend, mentor, former teammate) can you check in with today?",
                    "hint": "You do not have to carry the first 24 hours alone.",
                },
                {
                    "id": "runway_docs",
                    "question": "Do you have access to your separation notice, savings overview, or personal copies of work portfolio?",
                    "hint": "Helps prioritize administrative follow-ups when you are ready.",
                },
            ]
        if scenario == "lost-phone":
            return [
                {
                    "id": "linked_accounts",
                    "question": "Which critical accounts use that phone for 2FA, UPI/banking, or SIM login?",
                    "hint": "Determines lock and SIM suspension priority.",
                },
                {
                    "id": "secondary_access",
                    "question": "Do you have a laptop or trusted person's phone nearby to lock the device and call your carrier?",
                    "hint": "Speeds up remote lock and carrier freeze.",
                },
            ]
        if scenario == "missed-transport":
            return [
                {
                    "id": "destination_stakeholder",
                    "question": "Who needs to know you are delayed, and is there a hard check-in cutoff?",
                    "hint": "Lets you send one clear update before booking an alternative.",
                },
                {
                    "id": "route_options",
                    "question": "What backup transit, ride-share, or remote participation options are available?",
                    "hint": "Helps pick the fastest realistic fallback.",
                },
            ]
        return [
            {
                "id": "time_horizon",
                "question": "What needs attention in the next 2 hours versus later this week?",
                "hint": "Separates urgent stabilization from lower-priority tasks.",
            },
            {
                "id": "available_support",
                "question": "What tools, contacts, or backup options do you already have on hand?",
                "hint": "Grounds your checklist in real resources.",
            },
        ]

    def assess_and_plan(
        self,
        scenario: str,
        description: str,
        available_resources: str,
        answers: dict[str, str],
        focus_mode_override: str | None = None,
    ) -> AssessmentPlanOutput:
        resources_note = available_resources.strip() or "current personal resources"
        if scenario == "laptop-crash":
            focus_mode = focus_mode_override or "practical"
            return AssessmentPlanOutput(
                assessment_summary=(
                    "Immediate practical recovery focuses on locating cloud/sent copies, "
                    f"securing a temporary working device using {resources_note}, and "
                    "notifying stakeholders early if a deadline is at risk."
                ),
                practical_concerns=[
                    "Potential loss of unsaved local work before the deadline.",
                    "Need for a temporary device to inspect and submit recovered files.",
                    "Communicating transparently with the instructor or manager early.",
                ],
                potential_consequences=[
                    "Late submission penalty if recovery takes longer than expected.",
                    "Further disk corruption if aggressive repairs are attempted before checking backups.",
                ],
                focus_mode=focus_mode,
                plan_summary=(
                    "Prioritized laptop-crash recovery checklist grounded in your available backups and devices."
                ),
                actions=[
                    PlannedActionSpec(
                        title="Check cloud sync, email sent items, and shared chats",
                        description=(
                            "Search Google Drive, OneDrive, GitHub commits, Sent Mail, and messaging "
                            "threads from another device for the latest saved draft."
                        ),
                        priority="urgent",
                        order_index=1,
                    ),
                    PlannedActionSpec(
                        title="Switch to a backup device to verify recovered files",
                        description=(
                            "Use a secondary laptop, lab machine, or phone to open found copies "
                            "and confirm what still needs to be completed."
                        ),
                        priority="urgent",
                        order_index=2,
                    ),
                    PlannedActionSpec(
                        title="Draft and send a concise status/extension note if needed",
                        description=(
                            "Inform your instructor or teammate early with the timestamp of the crash, "
                            "what you have recovered, and a realistic submission ETA."
                        ),
                        priority="next",
                        order_index=3,
                    ),
                    PlannedActionSpec(
                        title="Preserve the crashed drive before repair attempts",
                        description=(
                            "Avoid repeated hard reboots or formatting; keep local storage untouched "
                            "until critical submission steps are safe."
                        ),
                        priority="later",
                        order_index=4,
                    ),
                ],
                sources=[
                    SourceRefSpec(
                        title="Deadline Recovery & Cloud Backup Triage Checklist",
                        source_name="RECLAIM Curated Playbook (Fallback)",
                        url_or_ref="knowledge://playbooks/laptop-crash-triage",
                        excerpt=(
                            "Check cloud revision history, git remotes, and sent attachments on a secondary "
                            "device before attempting local OS repairs."
                        ),
                        relevance_score=0.94,
                    ),
                    SourceRefSpec(
                        title="Clear Academic & Workplace Delay Communication Guide",
                        source_name="RECLAIM Curated Playbook (Fallback)",
                        url_or_ref="knowledge://playbooks/stakeholder-update",
                        excerpt=(
                            "Send a brief, factual update early stating what happened, current recovery "
                            "status, and proposed next milestone."
                        ),
                        relevance_score=0.86,
                    ),
                ],
            )

        if scenario == "job-loss":
            focus_mode = focus_mode_override or "emotional"
            return AssessmentPlanOutput(
                assessment_summary=(
                    "A sudden job loss creates immediate emotional shock alongside administrative "
                    "questions. Today's goal is grounding yourself and choosing one manageable "
                    "stabilization step rather than solving everything at once."
                ),
                practical_concerns=[
                    "Emotional overwhelm making it hard to prioritize the first 24 hours.",
                    "Preserving personal portfolio/documents and clarifying offboarding terms.",
                    "Planning short-term financial runway and support outreach.",
                ],
                potential_consequences=[
                    "Burnout or rash decisions if all job-search tasks are forced on day one.",
                    "Missing severance, benefits, or relieving-letter details if offboarding notes are misplaced.",
                ],
                focus_mode=focus_mode,
                plan_summary=(
                    "Gentle, one-step-at-a-time stabilization plan balancing emotional grounding and essential records."
                ),
                actions=[
                    PlannedActionSpec(
                        title="Take a 15-minute grounding pause and pick ONE focus for today",
                        description=(
                            "Step away from job boards for the moment. Choose a single small goal for "
                            "today and give yourself permission to handle the rest tomorrow."
                        ),
                        priority="urgent",
                        order_index=1,
                    ),
                    PlannedActionSpec(
                        title="Reach out to one trusted person",
                        description=(
                            "Send a brief message to a friend, family member, or mentor so you are not "
                            "processing the news in isolation."
                        ),
                        priority="urgent",
                        order_index=2,
                    ),
                    PlannedActionSpec(
                        title="Save personal offboarding and benefits details in one folder",
                        description=(
                            "Keep copies of your final pay, severance/notice terms, insurance end dates, "
                            "and HR contact details in a personal folder."
                        ),
                        priority="next",
                        order_index=3,
                    ),
                    PlannedActionSpec(
                        title="Schedule a calm 30-minute budget and runway review for tomorrow",
                        description=(
                            "List fixed monthly essentials and available savings once the initial shock settles."
                        ),
                        priority="later",
                        order_index=4,
                    ),
                ],
                sources=[
                    SourceRefSpec(
                        title="First 48 Hours After Sudden Job Loss: Stabilization Guide",
                        source_name="RECLAIM Curated Playbook (Fallback)",
                        url_or_ref="knowledge://playbooks/job-loss-first-48h",
                        excerpt=(
                            "Focus on immediate emotional decompression and one concrete administrative "
                            "action rather than launching an exhaustive job hunt on day one."
                        ),
                        relevance_score=0.95,
                    ),
                    SourceRefSpec(
                        title="Offboarding Checklist: Documents & Benefits to Confirm",
                        source_name="RECLAIM Curated Playbook (Fallback)",
                        url_or_ref="knowledge://playbooks/offboarding-records",
                        excerpt=(
                            "Verify written termination/relieving documentation, final payroll dates, "
                            "and health coverage continuity."
                        ),
                        relevance_score=0.88,
                    ),
                ],
            )

        focus_mode = focus_mode_override or "balanced"
        label = _SCENARIO_TITLES.get(scenario, "Crisis Recovery")
        return AssessmentPlanOutput(
            assessment_summary=(
                f"{label} triage based on your described situation and {resources_note}. "
                "Actions are ordered from immediate stabilization to follow-up."
            ),
            practical_concerns=[
                "Immediate containment of time-sensitive risk.",
                "Notifying affected people or institutions clearly.",
                "Using available backup tools and contacts effectively.",
            ],
            potential_consequences=[
                "Compounding delays if urgent containment steps are skipped.",
            ],
            focus_mode=focus_mode,
            plan_summary=f"Ordered recovery checklist for {label.lower()}.",
            actions=[
                PlannedActionSpec(
                    title="Handle the single highest-risk containment step first",
                    description=(
                        f"Address the immediate blocker in your situation ({description[:120]}) "
                        f"using {resources_note}."
                    ),
                    priority="urgent",
                    order_index=1,
                ),
                PlannedActionSpec(
                    title="Send a brief status update to anyone impacted",
                    description="Let key contacts know what changed and when you will follow up next.",
                    priority="next",
                    order_index=2,
                ),
                PlannedActionSpec(
                    title="Document what worked and plan the next 24-hour milestone",
                    description="Record confirmed facts and keep only realistic next steps on your list.",
                    priority="later",
                    order_index=3,
                ),
            ],
            sources=[
                SourceRefSpec(
                    title="Structured Crisis Triage Framework",
                    source_name="RECLAIM Curated Playbook (Fallback)",
                    url_or_ref=f"knowledge://playbooks/{scenario}",
                    excerpt=(
                        "Separate immediate containment from secondary follow-ups to keep decisions manageable."
                    ),
                    relevance_score=0.85,
                ),
            ],
        )

    def replan(
        self,
        scenario: str,
        description: str,
        available_resources: str,
        reason: str,
        new_context: str,
        completed_titles: list[str],
        focus_mode_override: str | None = None,
    ) -> ReplanOutput:
        focus_mode = focus_mode_override or ("emotional" if scenario == "job-loss" else "practical")
        context_note = new_context.strip() or reason.strip()
        completed_note = (
            f" Built on {len(completed_titles)} completed step(s)." if completed_titles else ""
        )

        actions: list[PlannedActionSpec] = [
            PlannedActionSpec(
                title="Re-align immediately around the updated constraint",
                description=(
                    f"Updated situation: {reason.strip()}. Adjust your immediate next step using: "
                    f"{context_note}."
                ),
                priority="urgent",
                order_index=1,
            ),
            PlannedActionSpec(
                title="Update stakeholders with your revised plan",
                description=(
                    "Share the changed circumstance and your updated timeline so expectations stay clear."
                ),
                priority="next",
                order_index=2,
            ),
            PlannedActionSpec(
                title="Review remaining backup options and pace yourself",
                description=(
                    f"Use {available_resources.strip() or 'available support'} for the next realistic "
                    "milestone and take a brief check-in afterward."
                ),
                priority="later",
                order_index=3,
            ),
        ]

        return ReplanOutput(
            focus_mode=focus_mode,
            plan_summary=(
                f"Adapted recovery plan responding to: {reason.strip()}.{completed_note}"
            ),
            actions=actions,
            sources=[
                SourceRefSpec(
                    title="Dynamic Replanning When Constraints Shift",
                    source_name="RECLAIM Curated Playbook (Fallback)",
                    url_or_ref="knowledge://playbooks/dynamic-replanning",
                    excerpt=(
                        "Re-prioritize around the newest bottleneck while preserving momentum from "
                        "steps already completed."
                    ),
                    relevance_score=0.90,
                ),
            ],
        )


def get_recovery_ai_adapter() -> RecoveryAIAdapter:
    """Return the active recovery AI adapter (fallback until app/ai/ is wired)."""
    return DeterministicRecoveryAdapter()
