from dataclasses import dataclass
import re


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
    "personal_safety_harassment": ("harass", "stalk", "threat", "assault", "unsafe", "abuse", "blackmail", "धमकी", "असुरक्षित"),
    "physical_health_safety": (
        "bleeding", "chest pain", "suicide", "self-harm", "hospital", "emergency",
        "accident", "injured", "trouble breathing", "shortness of breath", "faint",
        "dizzy", "allergic", "severe pain", "unconscious", "asthma", "fever", "आपातकाल",
    ),
    "digital_device_recovery": ("laptop", "phone", "stolen", "crashed", "sim", "imei", "backup", "password", "account"),
    "financial_banking": ("bank", "upi", "fraud", "scam", "money", "card", "unauthorized", "loan", "rent", "धोखाधड़ी", "बैंक"),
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


_SAFETY_CATEGORIES = frozenset({"personal_safety_harassment", "physical_health_safety"})


_BANK_ACCOUNT_RE = re.compile(r"\b(?:bank|savings|checking|current)\s+account\b")


def _keyword_matches(keyword: str, lower_text: str) -> bool:
    if " " in keyword or "-" in keyword:
        return keyword in lower_text
    if len(keyword) <= 4:
        return bool(re.search(rf"\b{re.escape(keyword)}\b", lower_text))
    return bool(re.search(rf"\b{re.escape(keyword)}", lower_text))


def classify_situation(text: str) -> SituationClassification:
    """Classify a situation into primary/secondary categories and safety urgency."""
    lower = text.lower()
    device_lower = _BANK_ACCOUNT_RE.sub("bank", lower)
    scored: list[tuple[int, int, int, str]] = []
    for order, (cat, keywords) in enumerate(_CATEGORY_KEYWORDS.items()):
        target = device_lower if cat == "digital_device_recovery" else lower
        hits = sum(1 for kw in keywords if _keyword_matches(kw, target))
        if hits > 0:
            safety_rank = 1 if cat in _SAFETY_CATEGORIES else 0
            scored.append((safety_rank, hits, -order, cat))

    if not scored:
        return SituationClassification(
            primary_category="mixed_unknown",
            secondary_categories=[],
            safety_concern=False,
            urgency="normal",
        )

    scored.sort(reverse=True)
    matched = [cat for _, _, _, cat in scored]
    safety = any(c in _SAFETY_CATEGORIES for c in matched)
    urgency = "urgent" if safety else "high" if len(matched) > 1 else "normal"
    return SituationClassification(
        primary_category=matched[0],
        secondary_categories=matched[1:],
        safety_concern=safety,
        urgency=urgency,
    )
