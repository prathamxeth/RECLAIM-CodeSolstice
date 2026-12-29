# Limitations

- **Phase 00 Scope:** Only the clean Next.js PWA foundation, manifest, service worker, offline fallback, and minimal setup-verification page are implemented.
- **No Product Features:** Onboarding, dashboard, authentication, domain database models, RAG pipelines, and LLM provider integrations are not yet implemented.
- **Local Docker:** PostgreSQL + pgvector requires Docker to run locally via `docker compose up -d db`.
- **Backend Integration Blocker:** `backend/app/api/` currently exposes only `GET /health`. Situation submission (`POST /api/v1/situations`) and AI/RAG plan generation endpoints are pending Sumit's and Ayush's backend implementations.

## Phase 11E — Reliability Notes (2026-12-29)
- Deterministic curated-knowledge fallback when Gemini is unavailable is not yet wired into `pipeline.py`; `GeminiProviderError` currently surfaces `503` / `unavailable` after bounded retries.
