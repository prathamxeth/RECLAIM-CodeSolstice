# Team Contributions

- **Pratham:** Frontend, UI/UX, RAG, AI architecture and overall project integration.
- **Sumit:** Backend, database, authentication and application logic.
- **Ayush:** APIs, external services and supporting integrations.

*Detailed commit-level contribution records will be updated as team members push to their respective feature branches.*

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
- **Phase 10D Production Recovery Investigation & Schema Hardening (2026-12-29):**
  - Investigated production errors against live Render (`https://reclaim-codesolstice.onrender.com`), live AI/RAG (`https://reclaim-codesolstice-bx5l.onrender.com`), `origin/feature/ai-rag`, and `origin/feature/api-integration`: confirmed `"AI generation service is currently unavailable."` originates in `backend/app/ai/rag/pipeline.py` on rapid/rate-limited Gemini calls, and `"Failed to persist recovery plan."` originates in `frontend/app/api/ai/stream/route.ts` when `POST /situations` fails (e.g. expired `accessToken` without BFF refresh rotation or legacy multi-step writes).
  - Hardened `PersistPlanRequest` and `PersistPlanActionInput` in `backend/app/schemas/recovery.py` (`"situation"` alias for `description`, `null`/blank normalization for optional fields, and `200`-char title truncation for DB column bounds); verified `24/24` Pytest passing.
- **Phase 11C Backend Reliability & Voice API Foundation (2026-12-29):**
  - Re-verified live Render `/persist-plan` (`201`, idempotent retry `SAME_ID=True`, `sources` persistence) and isolated `/plan`, `/replan`, and `/follow-up` `503` (`ai_service_unavailable`) on `reclaim-codesolstice` vs live `reclaim-codesolstice-bx5l` (`/api/v1/ai/analyze` returning `200`) to `AI_SERVICE_API_KEY` absence/mismatch on Render.
  - Added authenticated voice foundation routes (`POST /api/v1/voice/transcribe`, `POST /api/v1/voice/synthesize`) in `backend/app/api/voice.py` and registered them in `backend/app/main.py` with `python-multipart` support, `VoiceProvider` protocol (`backend/app/services/voice_service.py`) for Ayush's Sarvam adapter, in-memory-only uploads, per-user rate limiting (`429`), size/MIME/duration/timeout guardrails (`413`/`415`/`400`/`504`), and `503` (`voice_provider_unavailable`) fallback when unconfigured.
  - Added Pytest coverage in `backend/tests/test_voice.py` and verified all 12 Spark moods + newest-first check-in history in `backend/tests/test_recovery_flow.py` without schema changes; verified `32/32` Pytest passing.
- **Phase 11G.5 Persistent Conversational Recovery Backend (`feature/conversational-backend`, 2026-12-30):**
  - Created isolated branch `feature/conversational-backend` from `origin/integration/reclaim-conversation-v1` (preserving frozen `feature/backend` at `c535d4c` and teammate `df8afa5`/`ceaeaaa` commits).
  - Added `ConversationMessage` (`conversation_messages` with `role` check, `(situation_id, idempotency_key, role)` unique constraint, `(situation_id, created_at)` index) and optional nullable `situations` resolution feedback columns (`helpfulness_rating`, `resolution_outcome`, `resolution_feedback`, `resolution_mood`, `resolved_at`) via single additive Alembic migration `9c4d8e2a1b3f` (`down_revision = f1874f62662f`).
  - Added `GET`/`POST /api/v1/situations/{situation_id}/messages` (three-phase non-holding-transaction persistence with `extra="forbid"`, `milestone_action_id` ownership verification, `after`/`before` cursor pagination, `idempotency_key` replay, `503` user-message preservation, and `RemoteHTTPAIService.converse()` wired to `POST /converse`), plus `POST /api/v1/situations/{situation_id}/resolve` and optional feedback fields on `PATCH /api/v1/situations/{situation_id}`.
  - Added `backend/tests/test_conversation.py` and verified isolated Alembic upgrade/downgrade + `84/84` Pytest passing.
- **Phase 11G.5B Conversational Persistence Safety Audit (`feature/conversational-backend`, 2026-12-30):**
  - Audited concurrency, `idempotency_key` mismatch handling, `partially_resolved`/`unresolved` outcomes, identical-timestamp deterministic ordering, `503` recovery, optional feedback/skip behavior, and replan preservation in `backend/tests/test_conversation_safety_audit.py`.
  - Fixed three verified safety defects in `backend/app/services/situation_service.py`: added `_turn_single_flight` serialization so concurrent identical requests invoke AI only once (`1` provider call, `1` user + `1` assistant row), added `_assert_matching_turn_content` (`409 idempotency_key_conflict` when an `idempotency_key` is reused with different `content`), and guarded `resolve_situation`/`update_situation` so `"partially_resolved"` and `"unresolved"` outcomes preserve `status="active"` and `resolved_at=None`; verified `89/89` Pytest passing.
### Ayush Tripathi — [@ayushnlp](https://github.com/ayushnlp)

**API Integration & Hybrid RAG Engineering**

Key implementation checkpoints:

- `446ac5c` — Multi-domain classification and relevance-gated source authority.
- `77ac8b9` — Outcome-aware AI replanning and context isolation.
- `bb7c434` — Multi-domain retrieval and unreliable citation filtering.
- `2e7dd78` — Banking classification correction and endpoint-level regression verification.
- `8bb5935` — Emergency escalation and financial cyberfraud safety distinctions.

Contributed to hybrid retrieval, API reliability, citation safeguards,
adaptive recovery planning and live staging acceptance.
