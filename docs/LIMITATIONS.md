# Limitations

- **Phase 00 Scope:** Only the clean Next.js PWA foundation, manifest, service worker, offline fallback, and minimal setup-verification page are implemented.
- **No Product Features:** Onboarding, dashboard, authentication, domain database models, RAG pipelines, and LLM provider integrations are not yet implemented.
- **Local Docker:** PostgreSQL + pgvector requires Docker to run locally via `docker compose up -d db`.
- **Backend Integration Blocker:** `backend/app/api/` currently exposes only `GET /health`. Situation submission (`POST /api/v1/situations`) and AI/RAG plan generation endpoints are pending Sumit's and Ayush's backend implementations.

## Phase 09D — Integration & Deployment Notes (2026-12-29)
- `integration/reclaim-final` is verified locally; live Render production deployment (`https://reclaim-codesolstice.onrender.com`) and end-to-end browser verification against the newly deployed atomic `persist-plan` endpoint remain pending until deployment.
- Uncommitted Phase 10A Spark emotional support WIP was stashed on `feature/ai-rag` (`wip: spark-emotional-support`) and excluded from `integration/reclaim-final`.
