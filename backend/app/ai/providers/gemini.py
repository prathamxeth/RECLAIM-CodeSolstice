import asyncio
import os
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.integrations.config import IntegrationSettings
from app.integrations.llm_provider import GeminiLLMProvider


class _GeminiActionSchema(BaseModel):
    """Validated action item returned by Gemini."""

    title: str = Field(..., min_length=1, max_length=300)
    explanation: str = Field(default="", max_length=2000)
    source_url: str | None = Field(default=None)


class _GeminiPlanSchema(BaseModel):
    """Validated recovery plan returned by Gemini."""

    title: str = Field(..., min_length=1, max_length=300)
    summary: str = Field(..., min_length=1, max_length=2000)
    actions: list[_GeminiActionSchema] = Field(..., min_length=1)


def _build_settings_from_env() -> IntegrationSettings:
    timeout_raw = os.getenv("GEMINI_TIMEOUT_SECONDS", "").strip()
    model_raw = os.getenv("GEMINI_MODEL", "").strip()
    return IntegrationSettings(
        llm_provider="gemini",
        llm_model=model_raw or "gemini-2.5-flash",
        api_timeout_seconds=float(timeout_raw) if timeout_raw else 25.0,
        llm_temperature=0.2,
    )


async def generate_structured_plan(
    situation: str,
    context_blocks: list[str],
    *,
    transport: httpx.BaseTransport | None = None,
) -> dict[str, Any]:
    """Call shared GeminiLLMProvider to organize retrieved guidance into a validated plan."""
    settings = _build_settings_from_env()
    if settings.llm_api_key is None or not settings.llm_api_key.get_secret_value().strip():
        raise RuntimeError("GEMINI_API_KEY is not configured")

    provider = GeminiLLMProvider(
        api_key=settings.llm_api_key.get_secret_value(),
        model=settings.llm_model,
        base_url=settings.llm_base_url,
        timeout_seconds=settings.api_timeout_seconds,
        max_retries=settings.api_max_retries,
        temperature=settings.llm_temperature,
        transport=transport,
    )

    system_prompt = (
        "You are RECLAIM, a calm crisis-recovery assistant. "
        "Using ONLY the provided verified sources, return valid JSON with keys: "
        'title (string), summary (string), actions (list of {title, explanation, source_url}). '
        "Never fabricate URLs or sources."
    )
    user_prompt = (
        f"Situation: {situation}\n\n"
        "Verified Sources:\n" + "\n".join(context_blocks)
    )

    result = await asyncio.to_thread(
        provider.generate_structured,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        response_schema=_GeminiPlanSchema,
    )
    if result.parsed_json is None:
        raise RuntimeError("Gemini provider returned empty parsed payload")
    return result.parsed_json
