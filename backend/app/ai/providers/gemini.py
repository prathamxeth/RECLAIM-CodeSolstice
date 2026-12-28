import json
import os
import httpx


async def generate_structured_plan(
    situation: str,
    context_blocks: list[str],
) -> dict:
    """Call Gemini REST API to organize retrieved guidance into a recovery plan."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")

    model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"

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

    async with httpx.AsyncClient(timeout=20.0) as client:
        res = await client.post(url, json=payload)
        res.raise_for_status()
        data = res.json()

    text = data["candidates"][0]["content"]["parts"][0]["text"]
    return json.loads(text)
