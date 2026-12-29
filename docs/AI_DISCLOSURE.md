# AI Disclosure

## Phase 01 — Project Foundation (2026-12-28)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Low)) was used to scaffold the repository structure, configuration files, FastAPI health endpoint, CI workflow, and initial documentation templates.
- No LLM provider or RAG pipeline has been integrated into the application runtime yet.
- All generated files were verified locally via `pytest`, `npm run lint`, `tsc --noEmit`, and `npm run build` where applicable.

## Phase 01 — Backend Environment Setup (`feature/backend`, 2026-12-28)
- **AI Assistant Used:** Antigravity was used by Sumit to assist with Git branching, local backend environment setup, Alembic initialization, Docker/PostgreSQL verification, and documentation updates.
- **Tools Used:** Git, Python 3.12 (`venv`, `pip`), Docker Desktop & Docker Compose (`pgvector/pgvector:pg16`), `psql`, Alembic, Uvicorn, PowerShell HTTP checks (`Invoke-WebRequest`), and Pytest.
- **Files Created / Modified:**
  - `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/README`, `backend/alembic/script.py.mako`, `backend/alembic/versions/.gitkeep`
  - `docs/CONTRIBUTIONS.md`, `docs/AI_DISCLOSURE.md`, `docs/BUILD_LOG.md`
- **Verification Performed:**
  - Verified SQLAlchemy connectivity (`app.core.database.check_database_connection()` returned `True`) against PostgreSQL 16.16.
  - Verified `pgvector` extension (`vector 1.0.0`) in `reclaim_db`.
  - Verified Alembic migration readiness (`alembic heads`, `alembic history`, `alembic current`) with zero application tables created.
  - Verified FastAPI server startup via Uvicorn: `GET /health` (`200 OK`), `GET /docs` (`200 OK`, Swagger UI), CORS preflight `OPTIONS /health` for `http://localhost:3000`, and structured logging output.
  - Ran `pytest -v` in `backend/`: `1 passed` (`tests/test_health.py::test_health_endpoint`).

## Phase 02 — Database Schema, JWT Auth & Core Recovery APIs (`feature/backend`, 2026-12-28)
- **AI Assistant Used:** Antigravity assisted Sumit with designing and implementing the Phase 02 SQLAlchemy models, Alembic migration, JWT authentication, FastAPI CRUD/replanning endpoints, deterministic fallback adapter, seed script, and Pytest suite.
- **Runtime AI / RAG Status:** No live LLM or RAG pipeline is called at runtime in `feature/backend`; `app/services/recovery_ai_adapter.py` provides a typed `RecoveryAIAdapter` protocol and a deterministic curated fallback (`DeterministicRecoveryAdapter`) with non-diagnostic disclaimers until `app/ai/` is integrated.
- **Tools Used:** Python 3.12, FastAPI, Pydantic, SQLAlchemy, Alembic, PyJWT, bcrypt, PostgreSQL (`psql`), Uvicorn, PowerShell `Invoke-RestMethod`, and Pytest.
- **Files Created / Modified:**
  - `backend/requirements.txt`, `backend/.env.example`, `backend/app/core/config.py`, `backend/app/core/database.py`, `backend/app/core/security.py`, `backend/app/main.py`
  - `backend/app/models/` (`__init__.py`, `user.py`, `situation.py`, `recovery.py`)
  - `backend/alembic/env.py`, `backend/alembic/versions/301e925645a0_create_initial_reclaim_schema.py`
  - `backend/app/schemas/` (`__init__.py`, `auth.py`, `recovery.py`)
  - `backend/app/services/` (`auth_service.py`, `recovery_ai_adapter.py`, `situation_service.py`)
  - `backend/app/api/` (`deps.py`, `auth.py`, `situations.py`, `actions.py`)
  - `backend/scripts/seed_demo.py`, `backend/tests/` (`conftest.py`, `test_auth.py`, `test_recovery_flow.py`)
  - `docs/CONTRIBUTIONS.md`, `docs/AI_DISCLOSURE.md`, `docs/BUILD_LOG.md`
- **Verification Performed:**
  - Applied Alembic migration `301e925645a0` to PostgreSQL `reclaim_db` and verified all 7 tables (`users`, `situations`, `recovery_plans`, `action_items`, `emotional_checkins`, `source_references`, `alembic_version`).
  - Executed `backend/scripts/seed_demo.py` and verified seeded PostgreSQL rows (`1` user, `2` situations, `2` plans, `8` actions, `2` check-ins, `4` sources).
  - Verified live Uvicorn endpoints against PostgreSQL: `POST /api/v1/auth/demo`, `GET /api/v1/auth/me`, `GET /api/v1/situations`, `GET /api/v1/situations/{id}`, and `GET /openapi.json` (`11` paths).
  - Ran `pytest -v` in `backend/`: `6 passed` across `test_health.py`, `test_auth.py`, and `test_recovery_flow.py`.

## Phase 02 Refactor — Native Expo 8-Table Backend & `503` AI Boundary (`feature/backend`, 2026-12-28)
- **AI Assistant Used:** Antigravity assisted Sumit with refactoring `feature/backend` to the React Native (Expo) 8-table PostgreSQL schema, rotating refresh-session JWT auth, `/api/v1` routers, dashboard calculations, explicit `503` AI service boundary, and Pytest suite.
- **Runtime AI / RAG Status:** Removed deterministic mock plan generation. `POST /api/v1/situations/{id}/plan` and `POST /api/v1/situations/{id}/replan` return `503 Service Unavailable` (`ai_service_unavailable`) unless Pratham's AI service is configured via `AI_SERVICE_URL` or `get_ai_service()`.
- **Verification Performed:**
  - Verified clean `alembic downgrade base` and `alembic upgrade head` (`d45cbc638d53`) creating the 8 normalized tables in `reclaim_db`.
  - Ran `.\.venv\Scripts\pytest.exe -v` (`8 passed`) covering auth/refresh rotation/reuse detection/expiration, profile CRUD, situations/context CRUD, manual actions & `action_events`, check-ins, dashboard metrics, `503` AI boundary, connected replan completed-action preservation, cross-user isolation, `422` invalid input handling, and OpenAPI docs.
  - Verified live Uvicorn (`--host 0.0.0.0 --port 8000`) + PostgreSQL persistence directly in `reclaim_db` across `users`, `situations`, `situation_context`, `recovery_plans`, `actions`, and `check_ins`, plus `503` on `/plan` and `204` cascade deletion.

## Phase 03 — Integration Readiness & Render/Neon Deployment Prep (`feature/backend`, 2026-12-28)
- **AI Assistant Used:** Antigravity assisted Sumit with Render/Neon deployment configuration (`render.yaml`, `backend/Procfile`), production `JWT_SECRET_KEY` length validation, AI HTTP adapter smoke tests, Expo E2E flow tests, and documentation updates.
- **Teammate Branch Status:** `origin/feature/ai-rag` remains at `5a97d42`, so the explicit `503 Service Unavailable` (`ai_service_unavailable`) boundary remains active when `AI_SERVICE_URL` is unset or unreachable.
- **Verification Performed:**
  - Verified `AI_SERVICE_URL` dispatch to `POST /plan` and `POST /replan` with timeout handling and `503` fallback on timeout/upstream `502` via mocked `httpx.post` tests (`test_ai_integration.py`).
  - Verified Neon/Render SSL URL normalization, `APP_ENV=production` weak-secret rejection, log privacy (no secrets or situation descriptions logged), and Expo E2E smoke flow (`test_phase3_readiness.py`).
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `14 passed`.
  - Verified live `/openapi.json` export (`0.3.0`, `15` paths).

## Next.js PWA + BFF Backend Cleanup (`feature/backend`, 2026-12-29)
- **AI Assistant Used:** Antigravity assisted Sumit with inspecting `origin/integration/pwa-fullstack` (`14947fc`), removing obsolete Expo/native assumptions from backend config/docstrings/tests, and adding Next.js BFF proxy + configurable `CORS_ORIGINS` tests without altering the 8-table Neon schema, Alembic `d45cbc638d53`, or `503` AI boundary.
- **Verification Performed:**
  - Verified zero remaining Expo/native assumptions in `backend/` and `render.yaml`.
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `15 passed` (including `test_bff_end_to_end_smoke_flow_and_log_privacy` and `test_bff_proxy_refresh_flow_and_cors_configuration`).

## PWA/BFF Contract Audit & AI Integration Spec (`feature/backend`, 2026-12-29)
- **AI Assistant Used:** Antigravity assisted Sumit with auditing `origin/integration/pwa-fullstack` (`14947fc`) against live Render OpenAPI, updating `UserRegister` and `SituationCreate` compatibility for Next.js BFF callers, adding optional `AI_SERVICE_API_KEY` header support, documenting the `AI_SERVICE_URL` HTTP contract in `backend/app/services/ai_service.py`, and expanding Pytest verification.
- **Verification Performed:**
  - Verified live Render `https://reclaim-codesolstice.onrender.com/health` (`ok`, `production`) and `/openapi.json` (`0.3.0`, `15` paths).
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `17 passed` (including `full_name`/optional registration, minimal situation intake, and `AI_SERVICE_API_KEY` Bearer header dispatch).

## Non-Mutating Follow-Up Endpoint & Persistent RAG Sources (`feature/backend`, 2026-12-29)
- **AI Assistant Used:** Antigravity assisted Sumit with implementing additive Alembic migration `517dbfaf4d9f` (`recovery_plans.sources`, `actions.sources`), `SourceReference`, `POST /api/v1/situations/{id}/follow-up`, `RemoteHTTPAIService.follow_up()`, and citation persistence across `/plan` and `/replan`.
- **Verification Performed:**
  - Verified additive migration `d45cbc638d53 -> 517dbfaf4d9f` against `reclaim_db` with existing rows preserved (`sources = []`).
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `17 passed` (covering `/follow-up` `503` fallback, non-mutation of plan/version, cross-user `404` isolation, and persistence of plan/action `sources` across `/plan`, `/replan`, and `GET` calls).

## Phase 06 — Production AI/RAG Backend Integration (`feature/backend`, 2026-12-29)
- **AI Assistant Used:** Antigravity assisted Sumit with auditing `https://reclaim-codesolstice-bx5l.onrender.com/openapi.json`, aligning `RemoteHTTPAIService` request/response mapping (`title`, `summary`, `actions`, `explanation`, `sources`), creating additive migration `f1874f62662f`, adding atomic rollback/duplicate-plan protection, and updating tests.
- **Verification Performed:**
  - Verified additive migration `517dbfaf4d9f -> f1874f62662f` in `reclaim_db`.
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `20 passed` (covering live AI contract mapping, timeout/`502`/`503`/invalid-JSON fallback with zero partial DB writes, duplicate-plan protection, auth/refresh rotation, cross-user isolation, and BFF compatibility).
  - Verified live Render production endpoints (`auth/register`, `auth/login`, `auth/refresh`, manual actions, situation resolve/reopen, `dashboard`, `DELETE /users/me`), raised default `AI_SERVICE_TIMEOUT_SECONDS` to `45.0`, and verified all 3 demo scenarios directly against `https://reclaim-codesolstice-bx5l.onrender.com/api/v1/ai/analyze`.

## Phase 07 — Production Database & AI Service Verification (`feature/backend`, 2026-12-29)
- **AI Assistant Used:** Antigravity assisted Sumit with running redacted Phase 07 deployment, migration-chain, cross-user isolation, non-mutating `/follow-up`, and Pytest verification checks.
- **Verification Performed:**
  - Verified live Render `/health` (`ok`, `production`) and `/openapi.json` (`0.3.0`, `16` paths) and confirmed `9a1f2c3d4e5b` is absent from `backend/alembic/versions/` and `alembic_version`.
  - Verified local PostgreSQL `reclaim_db` at `f1874f62662f` (`recovery_plans.sources` and `actions.sources` as `jsonb`, `NOT NULL`, default `'[]'::jsonb`); direct SQL access to production Neon was not run locally because `backend/.env` points to `localhost:5432/reclaim_db`.
  - Verified live Render synthetic user flow (`register` -> `login` -> `refresh` rotation -> `POST /situations` -> `/follow-up` non-mutation -> cross-user `404` isolation -> `DELETE /users/me` `204`); `/plan` and `/follow-up` returned `503` pending matching `AI_SERVICE_API_KEY` configuration in Render.
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `20 passed`.

## Phase 09C Audit & Atomic `persist-plan` Endpoint (`feature/backend`, 2026-12-29)
- **AI Assistant Used:** Antigravity assisted Sumit with auditing `origin/feature/ai-rag` (`23e7f33`) and implementing `POST /api/v1/situations/persist-plan` with single-transaction rollback, `idempotency_key` deduplication, and `test_persist_plan.py`.
- **Verification Performed:**
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `23 passed` (including atomic plan/action citation persistence, idempotent retry deduplication, simulated commit-failure rollback leaving zero orphan rows, cross-user `404` isolation, and `/api/v1/dashboard` verification).

## Phase 10D — Production Recovery Failure Investigation (`feature/backend`, 2026-12-29)
- **AI Assistant Used:** Antigravity assisted Sumit with auditing live Render `/persist-plan`, `/plan`, `/replan`, `/follow-up`, and `reclaim-codesolstice-bx5l` `/api/v1/ai/analyze` & `/stream`, plus hardening `PersistPlanRequest` against BFF/LLM payload edge cases.
- **Verification Performed:**
  - Verified live Render `POST /api/v1/situations/persist-plan` (`201`), idempotency retry (`SAME_ID=True`), and `GET` citation persistence using a temporary synthetic user (`DELETE /api/v1/users/me` -> `204`).
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `24 passed` (including `test_persist_plan_handles_bff_situation_alias_nulls_and_long_titles`).

## Phase 11C — Backend Reliability & Voice API Foundation (`feature/backend`, 2026-12-29)
- **AI Assistant Used:** Antigravity assisted Sumit with diagnosing Render vs AI/RAG `AI_SERVICE_API_KEY` alignment, designing the `VoiceProvider` protocol (`backend/app/services/voice_service.py`), implementing `POST /api/v1/voice/transcribe` and `POST /api/v1/voice/synthesize` (`backend/app/api/voice.py`, `backend/app/schemas/voice.py`), configuring `VOICE_*` guardrails in `backend/app/core/config.py`, `backend/.env.example`, and `render.yaml`, and writing unit tests (`backend/tests/test_voice.py` and Spark mood check-in coverage in `backend/tests/test_recovery_flow.py`).
- **Verification Performed:**
  - Checked live Render `/health` (`200`), `/persist-plan` (`201` + idempotency + citation persistence, synthetic user deleted via `DELETE /api/v1/users/me` -> `204`), `/plan` & `/replan` & `/follow-up` (`503 ai_service_unavailable`), and `reclaim-codesolstice-bx5l` `/api/v1/ai/analyze` (`200`) with all secrets redacted.
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `32 passed` (zero audio bytes or transcript text logged; zero migrations added).
