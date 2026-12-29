# Team Contributions

- **Pratham:** Frontend, UI/UX, RAG, AI architecture and overall project integration.
- **Sumit:** Backend, database, authentication and application logic.
- **Ayush:** APIs, external services and supporting integrations.

*Detailed commit-level contribution records will be updated as team members push to their respective feature branches.*

## Phase 01 — API Integration Setup (`feature/api-integration`)
- **Ayush (APIs & Integration):**
  - Configured local development environments (`frontend/.env.local`, `backend/.env`, root `.env`, Python 3.12 `backend/.venv`, and `frontend/node_modules`) and added `frontend/.env.example`.
  - Created minimal frontend API client foundation (`frontend/lib/api/config.ts`, `frontend/lib/api/types.ts`, `frontend/lib/api/client.ts`) with environment-based URL config, `AbortController` timeouts, and typed error handling.
  - Created minimal backend integration foundation (`backend/app/integrations/__init__.py`, `config.py`, `errors.py`, `schemas.py`, `http_client.py`) for environment-based connector settings, `SecretStr` credential masking, timeout/error mapping, and Pydantic payload validation.
  - Added integration unit tests (`backend/tests/test_integrations.py`) and verified `/health`, `/docs`, CORS, frontend-backend connectivity, `pytest -v`, `npm run lint`, `tsc --noEmit`, and `npm run build`.

## Phase 02 — Native API Layer & Backend Contract Alignment (`feature/api-integration`)
- **Ayush (APIs & Integration):**
  - Inspected `origin/feature/backend` (`f1ca470`) FastAPI routes and Pydantic schemas, and verified `origin/feature/frontend` (`58e83df`) has not yet pushed the Expo migration checkpoint.
  - Replaced the Phase 01 `frontend/lib/api/` placeholder with a platform-independent, React Native/Expo-ready TypeScript API layer:
    - `frontend/constants/api.ts`: `EXPO_PUBLIC_API_BASE_URL` configuration (Android emulator, iOS simulator, physical device LAN template, production template), `/api/v1` endpoint map, and SecureStore key constants.
    - `frontend/types/api.ts`: TypeScript request/response contracts aligned with Sumit's `auth.py` and `recovery.py` schemas plus standardized `ApiErrorCode` union.
    - `frontend/services/api.ts`: Native `fetch` client with `AbortController` timeouts, external `AbortSignal` cancellation, Bearer auth injection, single-flight 401 refresh lock, safe idempotent `GET`-only retries, concurrent `GET` deduplication, offline fast-fail, and dev-only sanitized logging.
    - `frontend/services/auth.ts`: `SecureTokenStorage` + `createExpoSecureStoreAdapter` for `expo-secure-store`, in-memory access token management, session restoration, `handleAppResume()`, logout, and account lifecycle functions.
    - `frontend/services/situations.ts`, `recovery.ts`, `checkins.ts`, `dashboard.ts`: Typed domain services including `updateActionStatusOptimistic()` rollback support.

## Phase 03 — Gemini API Connector & Fallback Layer (`feature/api-integration`)
- **Ayush (APIs & Integration):**
  - Extended `backend/app/integrations/config.py` with `llm_model`, `llm_base_url`, `llm_temperature`, and `LLM_API_KEY` / `GEMINI_API_KEY` `SecretStr` support.
  - Implemented `backend/app/integrations/llm_provider.py` (`BaseLLMProvider`, `GeminiLLMProvider`, `LLMResult`, `get_llm_provider()`, `generate_with_fallback()`) using `httpx` REST calls (`x-goog-api-key` header), structured JSON validation, transient `429`/`5xx`/timeout retries, and deterministic fallback handling.
  - Added 4 Gemini connector unit tests in `backend/tests/test_integrations.py` using `httpx.MockTransport` (`12 passed` total).

## `feature/backend` — Sumit
- **Phase 01 Backend Environment & Database Setup (2026-12-28):**
  - Created `feature/backend` branch from `origin/develop`.
  - Set up Python 3.12 virtual environment (`backend/.venv`) and installed dependencies from `backend/requirements.txt`.
  - Configured local `.env` and `backend/.env` from `.env.example` templates (kept untracked).
  - Initialized Alembic configuration (`backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/README`, `backend/alembic/script.py.mako`, `backend/alembic/versions/.gitkeep`) wired to `app.core.config.get_settings().database_url` with no application tables created.
  - Started PostgreSQL 16 + `pgvector` container via `docker-compose.yml` and verified database connectivity, `pgvector` (`1.0.0`), Alembic readiness, FastAPI (`/health`, `/docs`, CORS, logging), and `pytest`.
- **Phase 02 Database Schema, JWT Auth & Core Recovery APIs (2026-12-28):**
  - Implemented SQLAlchemy ORM models (`User`, `Situation`, `RecoveryPlan`, `ActionItem`, `EmotionalCheckIn`, `SourceReference`) and generated/applied Alembic migration `301e925645a0` (`alembic upgrade head`) in `reclaim_db`.
  - Implemented JWT authentication (`/api/v1/auth/register`, `/login`, `/demo`, `/me`) using `PyJWT` and `bcrypt`.
  - Implemented situation intake, contextual assessment, versioned dynamic replanning, action tracking, emotional check-in, and source reference endpoints (`/api/v1/situations`, `/api/v1/actions`) aligned with `frontend/types/recovery.ts`.
  - Added deterministic recovery adapter interface (`app/services/recovery_ai_adapter.py`) with non-diagnostic safety metadata and `backend/scripts/seed_demo.py` (`demo@reclaim.app`).
  - Added Pytest coverage (`backend/tests/test_auth.py`, `backend/tests/test_recovery_flow.py`, `backend/tests/conftest.py`).
- **Expo/Native Architecture Refactor (2026-12-28):**
  - Refactored schema into 8 normalized PostgreSQL tables (`users`, `refresh_sessions`, `situations`, `situation_context`, `recovery_plans`, `actions`, `action_events`, `check_ins`) with Alembic migration `d45cbc638d53`.
  - Implemented short-lived JWT access tokens + rotating revocable `refresh_sessions` (`/api/v1/auth/register`, `/login`, `/refresh`, `/logout`) and user profile CRUD (`/api/v1/users/me`).
  - Implemented `/api/v1/situations`, `/context`, `/plan`, `/replan` (preserving completed actions), `/actions` (manual creation, reopening, `action_events` audit log), `/check-ins`, and `/api/v1/dashboard` progress calculations.
  - Replaced mock plan generation with explicit `503 Service Unavailable` boundary (`RecoveryAIService` hook in `app/services/ai_service.py`) until Pratham's AI/RAG service is connected.
  - Removed obsolete web CORS defaults, added production secret validation and structured `500` handling, and verified `8/8` Pytest tests plus live PostgreSQL persistence.
- **Phase 03 Integration Readiness & Render/Neon Deployment Prep (2026-12-28):**
  - Inspected `origin/feature/ai-rag` (`5a97d42`, no live AI service pushed yet) and `origin/feature/frontend` (`78cc313`, Expo React Native app) without merging or editing teammate files.
  - Added `render.yaml` and `backend/Procfile` for Render + Neon PostgreSQL deployment (`alembic upgrade head`, `--proxy-headers`, `/health`).
  - Strengthened `validate_production_security()` in `backend/app/core/config.py` to reject default or `<32`-char `JWT_SECRET_KEY` values in `production`.
  - Added Phase 03 Pytest suites (`backend/tests/test_ai_integration.py`, `backend/tests/test_phase3_readiness.py`) verifying `AI_SERVICE_URL` HTTP dispatch/timeout/`503` fallback, Neon SSL URL normalization, log privacy, and Expo E2E smoke flow (`14/14` passing).

## PWA Migration & BFF Integration (`feature/api-integration`)
- **Ayush (APIs & Integration):**
  - Created `backup/expo-stage7-before-pwa-merge` and checkpointed Stage 1–7 (`5609692`), then merged `origin/integration/pwa-fullstack` (`59a4de2`).
  - Adapted `frontend/constants/api.ts`, `frontend/services/api.ts`, `frontend/services/auth.ts`, and `frontend/app/api/proxy/[...path]/route.ts` for Next.js BFF HttpOnly cookie auth (`/api/auth/*`) and same-origin proxy (`/api/proxy/*`) with `X-Request-ID` correlation.
  - Consolidated `frontend/lib/recoveryApi.ts` onto `frontend/services/{situations,recovery}.ts` and added required `category` & `urgency` selectors in `frontend/app/intake/page.tsx` and `frontend/app/analysis/page.tsx`.
  - Preserved `backend/app/api/health.py` (`GET /health/ready`), `backend/app/main.py` (`request_correlation_middleware`), and `backend/app/integrations/*` (`GeminiLLMProvider`); verified `npm run lint`, `npx tsc --noEmit`, `npm run build`, `15/15` frontend BFF tests, and `29/29` backend `pytest` tests.
- **Next.js PWA + BFF Backend Cleanup (2026-12-29):**
  - Inspected `origin/integration/pwa-fullstack` (`14947fc`) to align with the Next.js BFF (`httpOnly` cookies inside Next.js, server-to-server `Authorization: Bearer` forwarding, and `/api/v1/auth/refresh` rotation on `401`).
  - Removed obsolete Expo/native assumptions from `backend/.env.example`, docstrings (`backend/app/models/user.py`, `backend/app/schemas/auth.py`), and tests (`backend/tests/test_auth.py`, `backend/tests/test_phase3_readiness.py`) while preserving all 8 DB models, Alembic migration `d45cbc638d53`, `503` AI boundary, and Render/Neon configs.
  - Added BFF proxy refresh + configurable `CORS_ORIGINS` verification (`15/15` Pytest passing).
- **PWA/BFF OpenAPI Audit & AI Contract Hardening (2026-12-29):**
  - Audited `origin/integration/pwa-fullstack` (`14947fc`) against live Render OpenAPI (`https://reclaim-codesolstice.onrender.com/openapi.json`): updated `UserRegister` to accept `full_name` (or `name`, optional with email-prefix fallback) and `SituationCreate` to default `category="general"` and `urgency="medium"`.
  - Documented that `sendFollowUpQuestion` in `frontend/lib/recoveryApi.ts` currently targets `POST /api/v1/situations/{id}/replan`; deferred any dedicated non-mutating `/follow-up` endpoint pending Pratham/Ayush contract alignment.
  - Added optional `AI_SERVICE_API_KEY` (`Authorization: Bearer`) support and full `AI_SERVICE_URL` HTTP contract docstrings in `backend/app/services/ai_service.py`, `backend/.env.example`, and `render.yaml`; verified `17/17` Pytest passing and live Render `/health` + `/openapi.json`.
- **Non-Mutating Follow-Up & Persistent RAG Sources (2026-12-29):**
  - Added additive Alembic migration `517dbfaf4d9f` (`down_revision = d45cbc638d53`) adding `sources` (`JSONB`/`JSON`, default `'[]'`) to `recovery_plans` and `actions` while preserving existing database rows.
  - Implemented `SourceReference`, `FollowUpRequest` (accepting `question` or `reason`), `FollowUpResponse`, and `POST /api/v1/situations/{id}/follow-up` backed by `POST {AI_SERVICE_URL}/follow-up` (`503` fallback when AI is unset/unavailable) without mutating plans or incrementing `version`.
  - Persisted plan-level and action-level RAG `sources` across `/plan`, `/replan`, and manual actions; updated `render.yaml` `startCommand` to run `alembic upgrade head && uvicorn ...`.
- **Phase 06 Production AI/RAG Backend Integration (2026-12-29):**
  - Audited live AI/RAG OpenAPI (`https://reclaim-codesolstice-bx5l.onrender.com/openapi.json`) and `origin/feature/ai-rag`: aligned `RemoteHTTPAIService` to send `situation` as `str`, `completed_actions` as `list[str]`, `new_constraints` as `str | None`, and both `Authorization: Bearer` and `X-Api-Key` headers when `AI_SERVICE_API_KEY` is set.
  - Mapped live AI response fields (`title`, `summary`, optional `explanation`, per-action `explanation` -> `description`, default `priority`/`position`, and plan/action `sources`) and added nullable `recovery_plans.title` and `recovery_plans.explanation` via additive Alembic migration `f1874f62662f` (`down_revision = 517dbfaf4d9f`).
  - Added atomic DB rollback and duplicate `/plan` protection in `backend/app/services/situation_service.py` so upstream failures return `503` with zero partial writes; verified `20/20` Pytest passing.
  - Raised default `AI_SERVICE_TIMEOUT_SECONDS` to `45.0` across `config.py`, `ai_service.py`, `.env.example`, and `render.yaml`, added safe upstream status-code warning logs, and verified production E2E flows on `https://reclaim-codesolstice.onrender.com` plus all 3 demo scenarios on `https://reclaim-codesolstice-bx5l.onrender.com/api/v1/ai/analyze`.
- **Phase 07 Production DB & AI Verification (2026-12-29):**
  - Verified live Render deployment (`/health`, `/openapi.json` with `16` paths including `/follow-up` and `RecoveryPlanRead.explanation`), confirmed linear Alembic chain (`d45cbc638d53 -> 517dbfaf4d9f -> f1874f62662f`) with zero `9a1f2c3d4e5b` migration present, and verified live auth rotation, `/follow-up` non-mutation, cross-user `404` isolation, and synthetic user cleanup (`204`).
- **Phase 09C Audit & Atomic `persist-plan` Endpoint (2026-12-29):**
  - Audited `origin/feature/ai-rag` (`23e7f33`, `frontend/app/api/ai/stream/route.ts`) and identified non-atomic multi-request writes, swallowed action errors, dropped `recovery_plans` metadata/citations, and missing idempotency.
  - Added `POST /api/v1/situations/persist-plan` (`PersistPlanRequest`, `PersistPlanActionInput`, `persist_streamed_plan()`) to atomically persist `situations`, `situation_context`, `recovery_plans` (`version`, `title`, `summary`, `explanation`, `sources`), and ordered `actions` (`priority`, `position`, `sources`) in a single DB transaction with `idempotency_key` deduplication and zero extra migrations.
  - Added `backend/tests/test_persist_plan.py` (`23/23` Pytest passing).
