import json
import logging
import os
import httpx

logger = logging.getLogger(__name__)


async def generate_structured_plan(
    situation: str,
    context_blocks: list[str],
) -> dict:
    """Call Gemini REST API to organize retrieved guidance into a recovery plan."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")

    model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
    timeout_s = float(os.getenv("GEMINI_TIMEOUT_SECONDS", "25.0"))
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    prompt = (
        "You are RECLAIM, a calm crisis-recovery assistant. "
        "Using ONLY the provided verified sources, return valid JSON with keys: "
        'title (string), summary (string), actions (list of {title, explanation, source_url}).\n\n'
        f"Situation: {situation}\n\n"
        "Verified Sources:\n" + "\n".join(context_blocks)
    )

    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
    }

    async with httpx.AsyncClient(timeout=timeout_s) as client:
        res = await client.post(
            url,
            headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
            json=payload,
        )
        if res.status_code >= 400:
            logger.error("Gemini API error: status=%s model=%s", res.status_code, model)
        res.raise_for_status()
        data = res.json()

    text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
    if text.startswith("```"):
        text = text.strip("`").removeprefix("json").strip()
    return json.loads(text)


async def generate_follow_up_answer(
    situation: str,
    question: str,
    context_blocks: list[str],
) -> dict:
    """Call Gemini REST API to answer a follow-up question using retrieved sources."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")

    model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
    timeout_s = float(os.getenv("GEMINI_TIMEOUT_SECONDS", "25.0"))
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    prompt = (
        "You are RECLAIM, a calm crisis-recovery assistant. "
        "Answer the user's follow-up question using ONLY the provided verified sources. "
        'Return valid JSON with keys: answer (string), cited_urls (list of strings).\n\n'
        f"Situation: {situation}\n"
        f"Question: {question}\n\n"
        "Verified Sources:\n" + "\n".join(context_blocks)
    )

    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
    }

    async with httpx.AsyncClient(timeout=timeout_s) as client:
        res = await client.post(
            url,
            headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
            json=payload,
        )
        if res.status_code >= 400:
            logger.error("Gemini follow-up error: status=%s model=%s", res.status_code, model)
        res.raise_for_status()
        data = res.json()

    text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
    if text.startswith("```"):
        text = text.strip("`").removeprefix("json").strip()
    return json.loads(text)
