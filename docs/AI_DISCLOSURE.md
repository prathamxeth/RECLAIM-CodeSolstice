# AI Disclosure

## Phase 01 — Project Foundation (2026-12-28)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Low)) was used to scaffold the repository structure, configuration files, FastAPI health endpoint, CI workflow, and initial documentation templates.
- No LLM provider or RAG pipeline has been integrated into the application runtime yet.
- All generated files were verified locally via `pytest`, `npm run lint`, `tsc --noEmit`, and `npm run build` where applicable.

## Phase 01 — API Integration Setup (`feature/api-integration`, 2026-12-28)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Medium)) was used by Ayush to configure the local development environment, scaffold the minimal frontend-backend API client (`frontend/lib/api/*`) and backend integration foundation (`backend/app/integrations/*`), write unit tests (`backend/tests/test_integrations.py`), and update Phase 01 disclosure documentation.
- No external LLM providers or third-party API services were connected to the application runtime in Phase 01.
- All integration code and configurations were verified locally via `pytest -v` (8 passed), `npm run lint`, `tsc --noEmit`, `npm run build`, and live `/health`, `/docs`, and CORS checks.

## Phase 02 — Native API Layer (`feature/api-integration`, 2026-12-28)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Medium)) was used by Ayush to inspect Sumit's backend schemas on `origin/feature/backend` and implement the platform-independent TypeScript API client (`frontend/constants/api.ts`, `frontend/types/api.ts`, `frontend/services/*.ts`).
- No Expo package or `expo-secure-store` dependency was added yet because `origin/feature/frontend` has not yet pushed the Expo migration; `auth.ts` exposes an `ExpoSecureStoreLike` adapter interface for drop-in integration.
- Verified locally via `npx tsc --noEmit`, `npm run lint`, and `pytest -v` (8 passed). Live Expo device/emulator testing (`npx expo-doctor`) and end-to-end auth/recovery flows against Sumit's DB-backed endpoints remain pending Expo migration and backend branch merge.

## Phase 03 — Gemini API Connector (`feature/api-integration`, 2026-12-28)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Medium)) was used by Ayush to implement `backend/app/integrations/llm_provider.py` (`GeminiLLMProvider`, `generate_with_fallback`) and unit tests in `backend/tests/test_integrations.py`.
- The connector targets the Google Gemini REST API (`generativelanguage.googleapis.com`) via `httpx` without adding extra SDK dependencies.
- Verified locally via `pytest -v` (`12 passed`) using `httpx.MockTransport`; live Gemini API calls require `GEMINI_API_KEY` / `LLM_API_KEY` in `backend/.env` at runtime.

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

## Phase 02A–02K — Native Expo React Native Migration & Motion System (2026-12-28)
- Migrated `frontend/` from Next.js/PWA to native-first Expo React Native (SDK 58) with Expo Router and TypeScript.
- Motion reference: *"Notes app onboarding whose mascot shrinks into the header"*, designed by Nikk Badlani (`@nikkbadlani` on X), found on `movin.design` (`https://movin.design/video/notes-app-with-orange-mascot/`). Note: External movin.design URLs were not directly fetched in the sandbox; motion timings, easings, and choreography were implemented from the provided specification.
- An AI coding assistant (Antigravity / Gemini Hydrogen (Low)) was used to generate the `ReclaimMascot` SVG/Reanimated component, `onboarding.tsx` motion choreography, `home.tsx` recovery dashboard, `ChecklistItemRow.tsx`, `recoveryStorage.ts`, and branding PNGs.
- No LLM provider, RAG pipeline, or backend API calls were integrated in this phase.

## Phase 03.1 — Home Dashboard (2026-12-28)
- Implemented the native Home Dashboard (`app/home.tsx`) with `Plus Jakarta Sans` + `Instrument Serif Italic` editorial header, peeking `ReclaimMascot`, `AnimatedInputBar`, `SegmentedControl`, `CircularProgressRing`, `DisclosureSources`, and `ToastBanner` (adapted from Reacticx interaction patterns using existing Reanimated/SVG/Haptics primitives).
