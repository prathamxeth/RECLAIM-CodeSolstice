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

## Brand Asset Reset (2026-12-29)
- Replaced starter/placeholder icons with production RECLAIM mascot and adaptive icon assets (`frontend/assets/branding/`) derived from the authoritative RECLAIM brand board, centralized in `frontend/constants/branding.ts`.

## Phase 00 — Strategic Reset to Next.js PWA (2026-12-29)
- Archived native Expo React Native work to `archive/native-expo` and rebuilt `frontend/` as a clean Next.js App Router PWA (`app/manifest.ts`, `public/sw.js`, `app/offline/page.tsx`, `ServiceWorkerRegister.tsx`) with `motion` and `prettier`.
- Preserved approved mascot source assets in `frontend/public/mascot/`.

## Design Reset — PETERIK-Inspired Editorial & Pixel-Cross System (2026-12-29)
- Adapted Pratham's pre-existing PETERIK light/dark design system (editorial serif + sans typography, pixel-cross grid visual language, and `#D71912` / `#FFD400` / `#20C4DF` / `#22C55E` palette) for RECLAIM.
- Removed previous mascot assets and implemented the typographic RECLAIM wordmark, `PixelCrossGrid`, `ThemeProvider`, and Welcome screen (`app/page.tsx`) using `motion` and Google Fonts (`Instrument Serif`, `Inter`, `Oswald`).

## Brand Identity Update — Cobalt & Gold R-Glyph & Wordmark (2026-12-29)
- Replaced temporary red typographic icons/wordmark with the approved standalone R-glyph (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) and transparent `RECLAIM` wordmark (`reclaim-wordmark.png`).
- Replaced PETERIK's red/cyan/yellow brand palette with RECLAIM's Cobalt (`#2954D1` light / `#5275F0` dark) and Golden Yellow (`#FFC94A`) tokens in `app/globals.css`, `PixelCrossGrid.tsx`, and `app/page.tsx`.
- Bumped service worker cache to `reclaim-shell-v2` in `public/sw.js`.

## PETERIK Motion System & Signature Custom Cursor (2026-12-29)
- Reused PETERIK's `cubic-bezier(0.22, 1, 0.36, 1)` spring easing and `160ms`/`240ms`/`320ms` reveal/collapse/expand timings from `PETERIK/frontend/src/livescript-design.css` in `frontend/lib/motion.ts`.
- Implemented `SplashScreen.tsx` (plays once per fresh session via `sessionStorage`, Cobalt & Gold pixel-cross illumination, R glyph + wordmark blur-to-focus reveal) and `CustomCursor.tsx` (fine-pointer-only Cobalt cross → Golden sparkle on interactive elements, preserving native cursors for inputs/disabled/touch/reduced-motion).

## Situation Intake Screen (`/intake`) (2026-12-29)
- Built `frontend/app/intake/page.tsx` adapting PETERIK's expanded composer with a Cobalt & Gold gradient border, `Instrument Serif` italic placeholder, auto-expanding textarea, keyboard submission, three selectable example situations, `sessionStorage` draft persistence, and `NEXT_PUBLIC_API_URL` submission with error/retry handling.
- Wired `"Get started →"` on `app/page.tsx` to `/intake`.

## Recovery Analysis Screen (`/analysis`) (2026-12-29)
- Implemented `frontend/app/analysis/page.tsx`, `frontend/components/AnalysisPixelMatrix.tsx`, and `frontend/lib/recoveryApi.ts`.
- Added PETERIK-adapted pixel-cross processing stages (Cobalt → Gold → Green), indeterminate loading state, `AbortController` cancellation, retry, and a strictly `NODE_ENV === "development"`-only laptop-crash fixture.

## Recovery Workspace (`/recovery`) (2026-12-29)
- Implemented `frontend/app/recovery/page.tsx` with editorial checklist rows, completion/undo, derived progress bar, expandable explanations & real RAG sources, and a Cobalt-to-Gold follow-up composer (`"Still need help?"`) with cancellation and retry.

## Dashboard (`/dashboard`) & Recovery Completion (2026-12-29)
- Implemented `frontend/app/dashboard/page.tsx` with Active/Resolved segmented navigation, editorial situation rows, derived progress, `Continue recovery`, and `Reopen` support.
- Added Recovery Completion state (`"Look how far you've come."` + green pixel-cross checkmark) to `frontend/app/recovery/page.tsx`.

## Full-Stack BFF Integration (`integration/pwa-fullstack`) (2026-12-29)
- Merged `origin/feature/backend` into `integration/pwa-fullstack` while preserving the Next.js PWA frontend.
- Implemented Next.js server-side BFF auth & API proxy (`app/api/auth/{login,register,logout,me}/route.ts` and `app/api/proxy/[...path]/route.ts`) with `HttpOnly`, `SameSite=Lax` cookies, refresh-token rotation, and same-origin CSRF checks targeting `BACKEND_API_URL=https://reclaim-codesolstice.onrender.com`.
- Added minimal editorial `/login` screen (`app/login/page.tsx`).

## PWA Migration & BFF Integration (`feature/api-integration`, 2026-12-29)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Medium)) assisted Ayush with merging `origin/integration/pwa-fullstack`, adapting `frontend/services/*` and `frontend/lib/recoveryApi.ts` to the Next.js BFF (`/api/proxy/*`, `/api/auth/*`), adding required `category` & `urgency` selectors in `frontend/app/intake/page.tsx` and `frontend/app/analysis/page.tsx`, and updating BFF unit/E2E tests.
- `GeminiLLMProvider` (`backend/app/integrations/llm_provider.py`) remains disconnected from `backend/app/services/ai_service.py` pending team coordination; `/plan` and `/replan` return `503 ai_service_unavailable` when `AI_SERVICE_URL` is unset.
- Verified locally via `npm run lint`, `npx tsc --noEmit`, `npm run build` (`15` Next.js routes), `15/15` frontend BFF tests, and `29/29` backend `pytest` tests.

## Phase 06 — RECLAIM RAG Pipeline & SSE Events (2026-12-29)
- Implemented `backend/app/ai/` (`rag/chunker.py`, `retrieval/hybrid.py`, `providers/gemini.py`, `guardrails/validator.py`, `rag/pipeline.py`) and `backend/app/api/ai_rag.py` (`/api/v1/ai/health`, `/api/v1/ai/analyze`, `/api/v1/ai/analyze/stream`).
- Updated `frontend/components/AnalysisPixelMatrix.tsx` to the 7×7 pixel-cross patterns from `reclaim-rag-motion.html`.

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
