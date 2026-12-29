# Build Log

## 2026-12-28 — Phase 01: Foundation Initialization
- Initialized Git repository `RECLAIM-CodeSolstice` on `main`.
- Created monorepo directory structure (`frontend/`, `backend/`, `knowledge/`, `docs/`, `.github/workflows/`).
- Initialized Next.js (App Router, TypeScript, Tailwind CSS, ESLint) frontend.
- Initialized Python 3.12 virtual environment (`backend/.venv`) and FastAPI backend with CORS, structured logging, and `/health` endpoint.
- Configured Docker Compose for PostgreSQL 16 + `pgvector`.
- Configured GitHub Actions CI workflow for frontend lint/typecheck/build and backend pytest.
- Created initial documentation files and environment variable templates.

## 2026-12-28 — Phase 01: Backend Environment Setup (`feature/backend` — Sumit)
- Cloned `RECLAIM-CodeSolstice`, fetched all remote branches, and branched `feature/backend` from `origin/develop`.
- Created Python 3.12.10 virtual environment (`backend/.venv`) and installed all dependencies from `backend/requirements.txt`.
- Copied `.env.example` and `backend/.env.example` to local `.env` and `backend/.env`.
- Started Docker Desktop and PostgreSQL 16 + `pgvector` (`reclaim-postgres`) via `docker compose up -d db` (resolved a local host port `5432` conflict by stopping an unrelated idle container `trumenu-postgres`).
- Enabled and verified `pgvector` (`1.0.0`) in `reclaim_db` and verified SQLAlchemy `check_database_connection()` (`True`).
- Initialized Alembic in `backend/` (`backend/alembic.ini`, `backend/alembic/`) configured to read `settings.database_url`, and verified `alembic current` with no application tables created.
- Verified Uvicorn FastAPI startup, `/health`, `/docs`, CORS preflight headers, console logging, and `pytest -v` (`1 passed`).

## 2026-12-28 — Phase 02: Database Schema, JWT Auth, and Core Recovery APIs (`feature/backend` — Sumit)
- Added `PyJWT`, `bcrypt`, and `email-validator` to `backend/requirements.txt` and updated `backend/.env.example`, `backend/app/core/config.py`, `backend/app/core/database.py`, and `backend/app/core/security.py`.
- Created SQLAlchemy ORM models (`users`, `situations`, `recovery_plans`, `action_items`, `emotional_checkins`, `source_references`) and applied Alembic migration `301e925645a0` to `reclaim_db`.
- Implemented `/api/v1/auth` (`/register`, `/login`, `/demo`, `/me`), `/api/v1/situations` (intake, list/history, detail, update, `/assess`, `/replan`, `/checkins`), and `/api/v1/actions/{action_id}`.
- Added deterministic recovery adapter (`DeterministicRecoveryAdapter`) with non-diagnostic safety disclaimers and `backend/scripts/seed_demo.py` seeding `demo@reclaim.app` with `laptop-crash` and `job-loss` scenarios.
- Added Pytest fixtures and tests (`test_auth.py`, `test_recovery_flow.py`); verified `6 passed` and live FastAPI + PostgreSQL responses.


## 2026-12-28 — Phase 02 Refactor: Expo/Native 8-Table Schema, Refresh Auth, and `503` AI Boundary (`feature/backend` — Sumit)
- Replaced earlier Phase 02 schema with 8 normalized PostgreSQL tables (`users`, `refresh_sessions`, `situations`, `situation_context`, `recovery_plans`, `actions`, `action_events`, `check_ins`) under clean Alembic migration `d45cbc638d53`.
- Implemented native Bearer JWT + rotating `refresh_sessions` auth (`/register`, `/login`, `/refresh`, `/logout`) and `/api/v1/users/me` (GET/PATCH/DELETE).
- Implemented `/api/v1/situations`, `/context`, `/plan`, `/replan`, `/actions`, `/check-ins`, and `/api/v1/dashboard` with strict cross-user ownership checks and Render/Neon PostgreSQL URL normalization.
- Removed `DeterministicRecoveryAdapter`; `POST /plan` and `POST /replan` now return `503 Service Unavailable` until Pratham's AI/RAG service is connected.
- Removed obsolete web-browser CORS defaults (`CORS_ORIGINS` empty by default, `allow_credentials=False`), added production `JWT_SECRET_KEY` startup validation and structured `500` error handling without sensitive log exposure.
- Verified clean Alembic upgrade from scratch, `8/8` Pytest pass (including token expiration and `422` validation tests), and live PostgreSQL persistence across all core tables.

## 2026-12-28 — Phase 03: Integration Readiness & Render/Neon Deployment Prep (`feature/backend` — Sumit)
- Inspected `origin/feature/ai-rag` (`5a97d42`) and `origin/feature/frontend` (`78cc313`); retained `503` AI boundary as no live AI service is pushed yet.
- Added root `render.yaml` and `backend/Procfile` for Render + Neon PostgreSQL deployment (`alembic upgrade head`, `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers`, `/health`).
- Hardened `validate_production_security()` in `backend/app/core/config.py` to enforce >=32-character non-default `JWT_SECRET_KEY` in production.
- Added `backend/tests/test_ai_integration.py` and `backend/tests/test_phase3_readiness.py`; verified `14/14` Pytest tests passing and `/openapi.json` (`15` paths).

## 2026-12-29 — Next.js PWA + BFF Backend Cleanup (`feature/backend` — Sumit)
- Inspected `origin/integration/pwa-fullstack` (`14947fc`) to confirm Next.js BFF auth cookie handling and server-to-server `Authorization: Bearer` proxying to FastAPI `/api/v1/*`.
- Removed obsolete Expo/native wording from `backend/.env.example`, `backend/app/models/user.py`, `backend/app/schemas/auth.py`, `backend/tests/test_auth.py`, and `backend/tests/test_phase3_readiness.py` while documenting `CORS_ORIGINS` for direct web requests.
- Preserved all 8 normalized tables (`d45cbc638d53`), rotating refresh sessions, `503` AI boundary, and Render/Neon deployment configs (`render.yaml`, `backend/Procfile`); verified `15/15` Pytest tests passing.

## 2026-12-29 — PWA/BFF Contract Audit & AI HTTP Spec (`feature/backend` — Sumit)
- Audited `origin/integration/pwa-fullstack` (`14947fc`) against live Render OpenAPI: updated `UserRegister` (`full_name` alias + optional fallback) and `SituationCreate` (`category="general"`, `urgency="medium"` defaults) to match `frontend/app/login/page.tsx` and `frontend/lib/recoveryApi.ts`.
- Documented `AI_SERVICE_URL` HTTP contract (`POST /plan`, `POST /replan`, timeout, `503` error schema) and added optional `AI_SERVICE_API_KEY` Bearer auth support in `backend/app/services/ai_service.py`, `backend/app/core/config.py`, `backend/.env.example`, and `render.yaml`.
- Verified `17/17` Pytest tests passing and live Render `/health` + `/openapi.json` (`15` paths).

## 2026-12-29 — Non-Mutating Follow-Up & Persistent RAG Sources (`feature/backend` — Sumit)
- Added additive Alembic migration `517dbfaf4d9f` (`down_revision = d45cbc638d53`) adding `sources` columns (`JSONB`/`JSON`, server default `'[]'`) to `recovery_plans` and `actions`.
- Added `SourceReference`, `FollowUpRequest` (`question` / `reason` alias), `FollowUpResponse`, and `POST /api/v1/situations/{id}/follow-up` dispatching to `POST {AI_SERVICE_URL}/follow-up` with `503` fallback and zero plan/action mutations.
- Persisted plan-level and action-level RAG `sources` in `situation_service.py` and `ai_service.py`; updated `render.yaml` `startCommand` to `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers`.
- Verified existing-row migration safety in `reclaim_db` and `17/17` Pytest tests passing.

## 2026-12-29 — Phase 06: Production AI/RAG Backend Integration (`feature/backend` — Sumit)
- Audited live AI/RAG OpenAPI (`https://reclaim-codesolstice-bx5l.onrender.com/openapi.json`) and aligned `RemoteHTTPAIService` payloads (`situation: str`, `completed_actions: list[str]`, `new_constraints: str | None`, `Authorization: Bearer` + `X-Api-Key`) and response parsing (`title`, `summary`, `explanation`, `actions`, `sources`).
- Added additive Alembic migration `f1874f62662f` (`down_revision = 517dbfaf4d9f`) adding nullable `recovery_plans.title` and `recovery_plans.explanation`.
- Added atomic transaction rollback and duplicate-plan protection in `situation_service.py`; verified `20/20` Pytest tests passing.
- Raised default `AI_SERVICE_TIMEOUT_SECONDS` to `45.0` and added safe upstream HTTP status logging in `ai_service.py` after verifying live Render production workflows and all 3 demo scenarios on `reclaim-codesolstice-bx5l.onrender.com`.

## 2026-12-29 — Phase 07: Production DB & AI Service Verification (`feature/backend` — Sumit)
- Verified live Render deployment (`/health` `ok`, `/openapi.json` `16` paths) and confirmed linear Alembic chain `d45cbc638d53 -> 517dbfaf4d9f -> f1874f62662f` without `9a1f2c3d4e5b`.
- Verified `recovery_plans.sources` and `actions.sources` (`jsonb`, `NOT NULL`, `'[]'::jsonb`) in local `reclaim_db`; verified live Render auth rotation, `/follow-up` non-mutation, cross-user `404` isolation, and synthetic user cleanup (`204`).
- Confirmed Render `/plan` and `/follow-up` fail closed (`503 ai_service_unavailable`) until matching `AI_SERVICE_API_KEY` is synced on Render; ran `pytest -v` (`20 passed`).

## 2026-12-29 — Phase 09C Audit & Atomic `persist-plan` Endpoint (`feature/backend` — Sumit)
- Audited `origin/feature/ai-rag` (`23e7f33`, `frontend/app/api/ai/stream/route.ts`) against `feature/backend` models and services.
- Implemented `POST /api/v1/situations/persist-plan` (`PersistPlanRequest`, `persist_streamed_plan`) to atomically persist `situations`, `situation_context`, `recovery_plans` (`version`, `title`, `summary`, `explanation`, `sources`), and `actions` (`priority`, `position`, `sources`) in a single transaction with `db.rollback()` and `idempotency_key` support (zero new migrations).
- Added `backend/tests/test_persist_plan.py` and verified `23/23` Pytest tests passing.

## 2026-12-29 — Phase 10D: Production Recovery Failure Investigation (`feature/backend` — Sumit)
- Audited live Render `/persist-plan` (`201` + idempotency + `sources` persistence verified), Render `/plan`/`/replan`/`/follow-up` (`503` due to `AI_SERVICE_API_KEY` mismatch/absence), and `reclaim-codesolstice-bx5l` `/api/v1/ai/analyze/stream` (`pipeline.py` emits `"AI generation service is currently unavailable."` on intermittent Gemini failures).
- Hardened `PersistPlanRequest` and `PersistPlanActionInput` in `backend/app/schemas/recovery.py` to accept `"situation"` alias, normalize `null`/empty optional fields, and clamp titles to 200 chars; verified `24/24` Pytest tests passing.

## 2026-12-29 — Phase 11C: Backend Reliability & Voice API Foundation (`feature/backend` — Sumit)
- Verified live Render `/persist-plan` (`201`, idempotency, citation persistence) and confirmed `/plan`, `/replan`, and `/follow-up` `503` (`ai_service_unavailable`) is isolated to missing/mismatched `AI_SERVICE_API_KEY` on `reclaim-codesolstice` while `reclaim-codesolstice-bx5l` `/api/v1/ai/analyze` returns `200`.
- Added `VoiceProvider` protocol (`backend/app/services/voice_service.py`), voice schemas (`backend/app/schemas/voice.py`, exported in `backend/app/schemas/__init__.py`), and authenticated voice routes `POST /api/v1/voice/transcribe` & `POST /api/v1/voice/synthesize` (`backend/app/api/voice.py`, registered in `backend/app/main.py`) with `python-multipart` support, `VOICE_*` env guardrails (`backend/app/core/config.py`, `backend/.env.example`, `render.yaml`), per-user rate limiting, memory-only uploads, zero audio/transcript logging, and `503` (`voice_provider_unavailable`) fallback until Ayush wires the Sarvam adapter.
- Verified `check_ins` supports all 12 Spark moods (`overwhelmed` through `determined`) with newest-first ordering and no new Alembic migration; ran `.\.venv\Scripts\pytest.exe -v` in `backend/` -> `32 passed`.
