# Phase 18A — Live Search Grounding & Hybrid RAG

## Overview
Phase 18A adds an opt-in, bounded **Gemini Google Search Grounding** adapter (`backend/app/ai/retrieval/live_search.py`) and integrates it into RECLAIM's existing hybrid retrieval (`backend/app/ai/retrieval/hybrid.py`), RAG pipeline (`backend/app/ai/rag/pipeline.py`), and citation guardrails (`backend/app/ai/guardrails/validator.py`).

## Feature Flags & Defaults
All live search behavior is **disabled by default**:

- `LIVE_SEARCH_ENABLED=false` (must be explicitly enabled)
- `LIVE_SEARCH_PROVIDER=gemini` (supports `gemini` or `tavily`; no silent fallback between paid providers)
- `LIVE_SEARCH_TIMEOUT_SECONDS=8` (fits within `GEMINI_DEADLINE_SECONDS=38.0` and `AI_SERVICE_TIMEOUT_SECONDS=45.0`)
- `LIVE_SEARCH_MAX_REQUESTS_PER_TURN=1`
- `LIVE_SEARCH_MAX_RESULTS=3`
- `TAVILY_API_KEY=<server-side-secret>` (required only when `LIVE_SEARCH_PROVIDER=tavily`)

## Providers
1. **Tavily (`LIVE_SEARCH_PROVIDER=tavily`, `TavilyLiveSearchProvider`):**
   - Calls `POST https://api.tavily.com/search` with `Authorization: Bearer <TAVILY_API_KEY>`.
   - Uses bounded basic search (`search_depth="basic"`, `max_results<=3`, `include_answer=false`, `include_raw_content=false`, `include_images=false`, `auto_parameters=false`) to stay at **1 credit per request** within Tavily's free **1,000 credits/month** Researcher plan (no credit card required).
   - Maps HTTP `432`/`433` to `quota_exhausted`, `429` to `rate_limit`, and `401`/`403` to `invalid_credentials`, falling back cleanly to curated RAG.
   - **Privacy & Terms:** Tavily documents SOC 2 compliance and zero-data-retention defaults; RECLAIM still sanitizes all queries via `sanitize_search_query()` before dispatch and preserves source `title` + `url` attribution with `provenance="live_search"`.
2. **Gemini Google Search Grounding (`LIVE_SEARCH_PROVIDER=gemini`, `GeminiLiveSearchProvider`):**
   - Calls `generateContent` with `tools: [{"google_search": {}}]`, extracts `groundingMetadata.groundingChunks`, and feeds fenced untrusted-data blocks into the existing structured JSON synthesis stage.
   - Note: Per Gemini API pricing docs, Search Grounding via API requires a billing-enabled project (`$14 / 1,000` queries beyond free monthly quota on paid tier).

## Architecture
1. **Curated-first retrieval:** `retrieve_hybrid_chunks()` always queries `knowledge/raw/` first.
2. **Bounded trigger:** Live search runs only when `LIVE_SEARCH_ENABLED=true` and curated retrieval is empty or insufficient for freshness/uncovered categories.
3. **Privacy-safe query planning:** `sanitize_search_query()` strips emails, URLs, phone numbers/IDs, and first-person narratives before calling Google Search.
4. **Two-stage Gemini compatibility:** The grounding call uses `tools: [{"google_search": {}}]` without `responseMimeType: "application/json"`, extracts genuine `groundingMetadata.groundingChunks`, and feeds fenced untrusted-data context blocks into the existing structured JSON synthesis stage.
5. **Citation provenance:** `validate_citations()` and `validate_follow_up_citations()` enforce HTTP(S) allowlisting against retrieved chunks and tag each citation with `provenance: "curated" | "live_search"`. The frontend (`ConversationTurnList.tsx`) renders a subtle `Web` badge when `provenance === "live_search"`.

## Billing & Free-Tier Note
Per Gemini API pricing documentation, Google Search grounding has a free-tier allowance (model/tier dependent) and is billed at `$14 / 1,000` search queries beyond free quota. Account-level free-tier eligibility for the project's `GEMINI_API_KEY` has **not** been live-verified; therefore `LIVE_SEARCH_ENABLED` remains `false` by default.
