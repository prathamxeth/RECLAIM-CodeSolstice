# Limitations

- **Phase 00 Scope:** Only the clean Next.js PWA foundation, manifest, service worker, offline fallback, and minimal setup-verification page are implemented.
- **No Product Features:** Onboarding, dashboard, authentication, domain database models, RAG pipelines, and LLM provider integrations are not yet implemented.
- **Local Docker:** PostgreSQL + pgvector requires Docker to run locally via `docker compose up -d db`.
- **Backend Integration Blocker:** `backend/app/api/` currently exposes only `GET /health`. Situation submission (`POST /api/v1/situations`) and AI/RAG plan generation endpoints are pending Sumit's and Ayush's backend implementations.

## Phase 09D — Integration & Deployment Notes (2026-12-29)
- `integration/reclaim-final` is verified locally; live Render production deployment (`https://reclaim-codesolstice.onrender.com`) and end-to-end browser verification against the newly deployed atomic `persist-plan` endpoint remain pending until deployment.
- Uncommitted Phase 10A Spark emotional support WIP was stashed on `feature/ai-rag` (`wip: spark-emotional-support`) and excluded from `integration/reclaim-final`.

- **Emotional Check-In Persistence:** Mood selections are currently stored in `sessionStorage` (`reclaim_current_mood`, `reclaim_mood_history`); wiring `POST /api/v1/situations/{id}/check-ins` for authenticated DB persistence is pending full session integration.

## Phase 09E — Remaining Blockers (2026-12-29)
- Live Render backend (`https://reclaim-codesolstice.onrender.com`) has not yet been deployed with `POST /api/v1/situations/persist-plan` from `integration/reclaim-final`, causing `/api/ai/stream` persistence to fail in live E2E testing.
- `test_cors_headers_on_health_endpoint` in `backend/tests/test_integrations.py` fails locally when `http://localhost:3000` is not in `CORS_ORIGINS`.

## Phase 11B — Voice & Bilingual Limitations (2026-12-29)
- `POST /api/voice/transcribe` and `POST /api/voice/synthesize` backend BFF routes are not yet implemented; `VoiceComposer` and `VoicePlayback` display honest unavailable states while preserving text input.
- Full EN/HI string coverage is complete on `/intake` and `/offline`, and partial on `/`, `/recovery`, `/dashboard`, `/analysis`, and `/login`.

## Phase 11E — Reliability Notes (2026-12-29)
- Deterministic curated-knowledge fallback when Gemini is unavailable is not yet wired into `pipeline.py`; `GeminiProviderError` currently surfaces `503` / `unavailable` after bounded retries.
