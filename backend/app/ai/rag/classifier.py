from dataclasses import dataclass


SITUATION_CATEGORIES = (
    "emotional_relationship",
    "physical_health_safety",
    "academic_difficulties",
    "scholarships_exams_applications",
    "financial_banking",
    "digital_device_recovery",
    "travel_disruption",
    "administrative_government",
    "career_employment",
    "personal_safety_harassment",
    "mixed_unknown",
)

_CATEGORY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "personal_safety_harassment": ("harass", "stalk", "threat", "assault", "unsafe", "abuse", "blackmail"),
    "physical_health_safety": ("bleeding", "chest pain", "suicide", "self-harm", "hospital", "emergency", "accident", "injured"),
    "digital_device_recovery": ("laptop", "phone", "stolen", "crashed", "sim", "imei", "backup", "password", "account"),
    "financial_banking": ("bank", "upi", "fraud", "scam", "money", "card", "unauthorized", "loan", "rent"),
    "travel_disruption": ("train", "irctc", "flight", "bus", "ticket", "missed", "stranded", "luggage"),
    "scholarships_exams_applications": ("scholarship", "exam", "admit card", "portal", "application", "jee", "neet", "cuet"),
    "academic_difficulties": ("assignment", "submission", "university", "professor", "thesis", "deadline", "semester"),
    "administrative_government": ("aadhaar", "pan", "passport", "fir", "police", "ceir", "certificate", "government"),
    "career_employment": ("job", "laid off", "fired", "offer", "internship", "resign", "salary"),
    "emotional_relationship": ("breakup", "lonely", "heartbreak", "overwhelmed", "anxious", "family", "relationship"),
}


@dataclass(frozen=True)
class SituationClassification:
    primary_category: str
    secondary_categories: list[str]
    safety_concern: bool
    urgency: str


def classify_situation(text: str) -> SituationClassification:
    """Classify a situation into primary/secondary categories and safety urgency."""
    lower = text.lower()
    matched: list[str] = []
    for cat, keywords in _CATEGORY_KEYWORDS.items():
        if any(kw in lower for kw in keywords):
            matched.append(cat)

    if not matched:
        return SituationClassification(
            primary_category="mixed_unknown",
            secondary_categories=[],
            safety_concern=False,
            urgency="normal",
        )

    safety = any(
        c in ("physical_health_safety", "personal_safety_harassment") for c in matched
    )
    urgency = "urgent" if safety else "high" if len(matched) > 1 else "normal"
    return SituationClassification(
        primary_category=matched[0],
        secondary_categories=matched[1:],
        safety_concern=safety,
        urgency=urgency,
    )
