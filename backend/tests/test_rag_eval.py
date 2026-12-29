from app.ai.retrieval.hybrid import infer_scenario, retrieve_relevant_chunks

# 30 manually reviewed evaluation cases: (situation, question, expected_url_or_None)
EVAL_CASES: list[tuple[str, str, str | None]] = [
    # Lost phone primary + contextual follow-ups
    ("I lost my phone in India.", "What should I do if I cannot access my Google account?", "https://support.google.com/accounts/answer/7682439"),
    ("I lost my phone in India.", "How do I block my IMEI on CEIR?", "https://ceir.sancharsaathi.gov.in/"),
    ("My phone was stolen.", "How do I stop UPI fraud?", "https://www.npci.org.in/"),
    ("I lost my Android phone.", "How do I remotely lock or erase it?", "https://www.google.com/android/find/"),
    ("I lost my iPhone.", "How do I mark it lost without 2FA?", "https://support.apple.com/en-in/104978"),
    ("Lost my mobile on the bus.", "Should I block my SIM card first?", "https://www.npci.org.in/"),
    ("Phone stolen at railway station.", "Where do I report the IMEI after FIR?", "https://ceir.sancharsaathi.gov.in/"),
    ("Lost my phone.", "Can I recover Gmail without backup codes?", "https://support.google.com/accounts/answer/7682439"),
    ("Lost my iPhone.", "How do I suspend Apple Pay?", "https://support.apple.com/en-in/104978"),
    ("Mobile missing.", "How to display a contact number on Android?", "https://www.google.com/android/find/"),
    # Laptop crash primary + contextual follow-ups
    ("My laptop crashed.", "How do I recover my unsaved Google Docs?", "https://support.google.com/docs/answer/190843"),
    ("Laptop crashed before submission.", "Where can I find cloud version history?", "https://support.google.com/docs/answer/190843"),
    ("Computer died before deadline.", "How should I email my professor?", "https://www.ugc.gov.in/"),
    ("Laptop won't boot.", "Should I check OneDrive or GitHub from my phone?", "https://support.google.com/docs/answer/190843"),
    ("Hardware failure before assignment.", "Can I request a short grace window?", "https://www.ugc.gov.in/"),
    ("Laptop crashed.", "How to access auto-saved cloud drafts?", "https://support.google.com/docs/answer/190843"),
    ("Laptop died.", "What evidence should I send my instructor?", "https://www.ugc.gov.in/"),
    ("Computer crashed.", "Check Google Drive from another device?", "https://support.google.com/docs/answer/190843"),
    ("Laptop failure.", "University academic deadline communication?", "https://www.ugc.gov.in/"),
    ("Laptop crashed.", "Avoid invasive disk repairs before checking cloud?", "https://support.google.com/docs/answer/190843"),
    # Missed train primary + contextual follow-ups
    ("I missed my train.", "Can I file a TDR on IRCTC?", "https://www.irctc.co.in/"),
    ("Missed my IRCTC train.", "What is the time window for TDR?", "https://www.irctc.co.in/"),
    ("I missed my train at the station.", "What helpline number can I call?", "https://railmadad.indianrailways.gov.in/"),
    ("Missed my railway train.", "How do I use RailMadad for assistance?", "https://railmadad.indianrailways.gov.in/"),
    ("Missed train.", "Can the station master help with TDR?", "https://www.irctc.co.in/"),
    ("Missed my train.", "Where do I check alternative train schedules?", "https://railmadad.indianrailways.gov.in/"),
    ("Missed IRCTC train.", "Online Ticket Deposit Receipt rules?", "https://www.irctc.co.in/"),
    ("Missed train.", "Dial 139 for Indian Railways?", "https://railmadad.indianrailways.gov.in/"),
    # Out-of-scope / insufficient evidence
    ("I forgot my umbrella.", "What is the weather in Mars?", None),
    ("My houseplant is wilting.", "How do I bake sourdough bread?", None),
]


def test_rag_30_case_evaluation_suite() -> None:
    assert len(EVAL_CASES) == 30
    hit_at_1 = 0
    hit_at_3 = 0
    mrr_sum = 0.0

    for situation, question, expected_url in EVAL_CASES:
        hint = infer_scenario(situation)
        results = retrieve_relevant_chunks(
            f"{situation} {question}", top_k=3, scenario_hint=hint
        )
        urls = [c.source_url for c in results]
        if expected_url is None:
            if not urls:
                hit_at_1 += 1
                hit_at_3 += 1
                mrr_sum += 1.0
        else:
            if urls and urls[0] == expected_url:
                hit_at_1 += 1
            if expected_url in urls:
                hit_at_3 += 1
                mrr_sum += 1.0 / (urls.index(expected_url) + 1)

    assert hit_at_1 / len(EVAL_CASES) >= 0.90
    assert hit_at_3 / len(EVAL_CASES) >= 0.95
    assert mrr_sum / len(EVAL_CASES) >= 0.90
