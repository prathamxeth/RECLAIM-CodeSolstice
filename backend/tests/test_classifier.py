from app.ai.rag.classifier import classify_situation


def test_classify_multi_label_laptop_academic() -> None:
    res = classify_situation("My laptop crashed before my university submission.")
    assert res.primary_category == "digital_device_recovery"
    assert "academic_difficulties" in res.secondary_categories
    assert res.safety_concern is False


def test_classify_safety_concern_is_urgent() -> None:
    res = classify_situation("Someone is blackmailing and threatening me.")
    assert res.primary_category == "personal_safety_harassment"
    assert res.safety_concern is True
    assert res.urgency == "urgent"


def test_classify_unknown_fallback() -> None:
    res = classify_situation("Something unexpected happened today.")
    assert res.primary_category == "mixed_unknown"
    assert res.secondary_categories == []


def test_financial_bank_account_not_misclassified_as_device_recovery() -> None:
    res = classify_situation("Unauthorized UPI debit from my bank account.")
    assert res.primary_category == "financial_banking"
    assert res.safety_concern is False
