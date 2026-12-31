# Build Log

## 2026-12-28 — Phase 01: Foundation Initialization
- Initialized Git repository `RECLAIM-CodeSolstice` on `main`.
- Created monorepo directory structure (`frontend/`, `backend/`, `knowledge/`, `docs/`, `.github/workflows/`).
- Initialized Next.js (App Router, TypeScript, Tailwind CSS, ESLint) frontend.
- Initialized Python 3.12 virtual environment (`backend/.venv`) and FastAPI backend with CORS, structured logging, and `/health` endpoint.
- Configured Docker Compose for PostgreSQL 16 + `pgvector`.
- Configured GitHub Actions CI workflow for frontend lint/typecheck/build and backend pytest.
- Created initial documentation files and environment variable templates.

## 2026-12-28 — Phase 02: Frontend Foundation & Design System
- Removed unused Next.js starter SVGs from `frontend/public/`.
- Established Neo-Retro Editorial design tokens in `frontend/app/globals.css` and `frontend/app/layout.tsx` (`Space Grotesk`, `JetBrains Mono`, `#F5F1E6` cream grid, `#00CFE5` cyan, `#FFDB00` yellow, `#F92685` hot pink, `#111111` near-black).
- Created reusable `AppShell` and `RetroWindow` components, `types/recovery.ts`, and `lib/scenarios.ts`.
- Built the landing page (`/`) and crisis-intake page (`/intake`) with local intake-state behavior.
- Updated `frontend/app/manifest.ts` and generated `icon.svg`, `icon-192.png`, and `icon-512.png` for PWA installability.
- Verified `npm run lint`, `npx tsc --noEmit`, `npm run build`, and live browser rendering on desktop and 360px mobile.

## 2026-12-28 — Phase 02A–02K: Expo React Native Migration & Motion System
- Created `pre-expo-migration` Git checkpoint tag and migrated `frontend/` from Next.js/PWA to Expo React Native (SDK 58) with Expo Router and strict TypeScript.
- Implemented dark-mode-first design tokens (`constants/theme.ts`) and centralized Reanimated motion config (`constants/motion.ts`).
- Built original vector `ReclaimMascot` (`components/onboarding/ReclaimMascot.tsx`) and animated welcome flow (`app/onboarding.tsx`) with measured layout-coordinate transformation.
- Built native recovery dashboard (`app/home.tsx`), reversible `ChecklistItemRow` (`components/ChecklistItemRow.tsx`), and `expo-secure-store` persistence (`services/recoveryStorage.ts`).
- Verified `npx tsc --noEmit`, `npm run lint`, `npx expo install --check`, and `npx expo-doctor` (20/20 checks passed).

## 2026-12-29 — Brand Asset Reset
- Removed obsolete starter PNGs from `frontend/assets/`.
- Generated 9 production branding assets in `frontend/assets/branding/` (iOS Liquid Glass light/dark/tinted icons, Android adaptive foreground/background/monochrome layers, transparent light/dark mascot variants, and static splash icon).
- Centralized asset references in `frontend/constants/branding.ts`, configured `frontend/app.json`, and updated `ReclaimMascot.tsx`.

## 2026-12-29 — Phase 00: Strategic Reset to Next.js PWA
- Preserved native Expo React Native work on `archive/native-expo` (`ae7a3ab`).
- Rebuilt `frontend/` with Next.js App Router, React, TypeScript (strict), Tailwind CSS, `motion`, ESLint, and Prettier.
- Configured PWA manifest (`app/manifest.ts`), safe app-shell service worker (`public/sw.js`), offline fallback (`app/offline/page.tsx`), and `NEXT_PUBLIC_API_URL` in `frontend/.env.example`.

## 2026-12-29 — Design Reset: Editorial & Pixel-Cross Welcome Screen
- Removed mascot assets and generated typographic RECLAIM PWA icons (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`).
- Implemented light (`#F6F5F3`) and dark (`#181818`) design tokens, `ThemeProvider`, `PixelCrossGrid`, and the Welcome screen (`app/page.tsx`).

## 2026-12-29 — Brand Identity Update: Cobalt & Gold
- Exported standalone R-glyph PWA icons and transparent `RECLAIM` wordmark from approved brand assets.
- Updated `globals.css`, `layout.tsx`, `PixelCrossGrid.tsx`, `page.tsx`, and `sw.js` (`reclaim-shell-v2`) to RECLAIM's Cobalt & Gold identity.

## 2026-12-29 — PETERIK Motion System, Splash & Custom Cursor
- Centralized PETERIK-adapted motion tokens in `frontend/lib/motion.ts`.
- Added `SplashScreen.tsx` and `CustomCursor.tsx`, wired into `app/page.tsx` and `app/layout.tsx`.
- Fixed React hydration error `#418` in `SplashScreen.tsx` and `ThemeProvider.tsx` by deferring `sessionStorage`, `localStorage`, and `matchMedia` reads until after mount.
- Verified production build in Chrome across Dark (`1440x900`) and Light (`390x844`) modes with zero hydration or application console errors.

## 2026-12-29 — Situation Intake Screen (`/intake`)
- Implemented `frontend/app/intake/page.tsx` and linked `"Get started →"` from `app/page.tsx`.
- Updated `public/sw.js` to `reclaim-shell-v3` with network-first navigation caching and automatic cleanup of obsolete `reclaim-shell-*` caches.
- Verified `backend/app/` currently exposes only `GET /health`; `/api/v1/situations` is pending backend implementation.

## 2026-12-29 — Recovery Workspace (`/recovery`)
- Implemented `frontend/app/recovery/page.tsx` and extended `frontend/lib/recoveryApi.ts`.

## 2026-12-29 — Dashboard (`/dashboard`) & Recovery Completion
- Implemented `frontend/app/dashboard/page.tsx` and completion flow in `frontend/app/recovery/page.tsx`.

## 2026-12-29 — Full-Stack BFF Integration (`integration/pwa-fullstack`)
- Merged `origin/feature/backend` (`e5a2a9e`) into `integration/pwa-fullstack`.
- Added Next.js BFF auth & proxy routes and `/login` screen; verified `npm run lint`, `npx tsc --noEmit`, `npm run build`, and live Render `/health` + `/openapi.json`.

## 2026-12-29 — Phase 06: RECLAIM RAG Pipeline & SSE Events
- Built curated India-relevant knowledge base (`knowledge/raw/`) and modular RAG pipeline (`backend/app/ai/`).
- Added `/api/v1/ai/{health,analyze,analyze/stream}` and updated `AnalysisPixelMatrix.tsx` to 7×7 prototype patterns.

## 2026-12-29 — Standalone AI/RAG Service Entry Point
- Added `backend/app/ai_main.py` for standalone Render deployment (`uvicorn app.ai_main:app --host 0.0.0.0 --port $PORT`, `healthCheckPath: /health`).
- Verified full `pytest -v` (20/20 passed) and frontend `lint`, `tsc --noEmit`, and `npm run build`.

## Phase 08 — Citation Normalization & Live Render Health (2026-12-29)
- Normalized citation objects in `validator.py` to include `id`, `source_id`, `title`, `url`, `excerpt`, and `snippet`.
- Verified live Render AI/RAG `/health` and `/api/v1/ai/health` (`{"status":"ok","service":"reclaim-ai-rag"}`), plus `23/23` backend `pytest` and frontend `lint`/`tsc`/`build`.

## 2026-12-29 — Phase 08B: Context-Aware RAG Hardening
- Expanded `knowledge/raw/lost_phone_india.json` with Google Account Recovery and Apple Support guidance.
- Added `infer_scenario()` and scenario-boosted retrieval in `backend/app/ai/retrieval/hybrid.py` and wired into `POST /follow-up`.
- Added 30-case RAG evaluation suite (`backend/tests/test_rag_eval.py`); all 24 backend `pytest` tests passed.

## Phase 09D — Final Full-Stack Reconciliation and Atomic Recovery Persistence (2026-12-29)
- Created integration branch `integration/reclaim-final` from `origin/feature/ai-rag` and merged `origin/feature/backend` (`8f62381`) -> `4fada38`.
- Verified single Alembic head `f1874f62662f` (`d45cbc638d53_create_reclaim_8_table_schema.py`, `517dbfaf4d9f_add_persistent_rag_sources.py`, `f1874f62662f_add_plan_title_and_explanation.py`) with `9a1f2c3d4e5b` removed.
- Replaced sequential persistence in `frontend/app/api/ai/stream/route.ts` with atomic `POST /api/v1/situations/persist-plan` (`PersistPlanRequest`), emitting `ready` only after authoritative persistence succeeds.
- Verified locally: `backend/.venv/bin/pytest -v` (30 passed, 1 warning), `npm run lint`, `npx tsc --noEmit`, and `npm run build` (0 errors, 16 routes).

## 2026-12-29 — Spark Emotional Support Experience
- Created `frontend/components/spark/*` and `frontend/lib/{sparkMotion,emotionalSupport}.ts`.
- Integrated Spark across `/`, `/intake`, `/analysis`, `/recovery`, and `/dashboard`; verified `lint`, `tsc`, `build`, and live browser rendering.

## Phase 09E — Complete Branch Reconciliation, Spark Restoration & Live Verification (2026-12-29)
- Reconciled Ayush's `origin/feature/api-integration` (`dbc4b62`): `backend/app/integrations/`, `backend/app/api/health.py` (`/health/ready`), `backend/app/main.py` (`X-Request-ID` correlation middleware), `backend/tests/test_integrations.py`, `frontend/services/*`, `frontend/constants/api.ts`, and `frontend/types/api.ts`.
- Restored Phase 10A Spark emotional support from `stash@{0}` (`wip: spark-emotional-support`) onto `integration/reclaim-final` while retaining the stash.
- Scoped `reclaim_current_mood` and `reclaim_mood_history` in `frontend/lib/emotionalSupport.ts` by `scopeKey` and added `clearAllEmotionalState()`.
- Audited `CheckInCreate` / `CheckInRead` (`POST/GET /api/v1/situations/{id}/check-ins`) and confirmed full compatibility with Spark's 12 moods and optional reflections.
- Local checks: `backend/.venv/bin/pytest -v` -> 44 passed, 1 failed (`test_cors_headers_on_health_endpoint` due to local `.env` CORS origin config); `npm run lint`, `npx tsc --noEmit`, and `npm run build` -> 0 errors (16 routes).
- Live E2E (`http://localhost:3000` -> Render): Registration (`201`), `/dashboard` (`200`), session restoration, Spark mood selection (`Anxious`), and mobile dark mode (`390x844`, 0 overflow, 0 console/hydration errors) passed. `/analysis` SSE stream reached Render but failed on `"AI generation service is currently unavailable."` / `"Failed to persist recovery plan."` because live Render has not yet been deployed with `integration/reclaim-final` (`persist-plan`).

## Phase 10E & 11B — Signature Motion, Bilingual Voice-First & Recovery Persistence (2026-12-29)
- Implemented 7 reusable motion components (`StatusShimmer`, `StatusTransition`, `AmbientParticles`, `EditorialReveal`, `ResponseReveal`, `RecoveryProgress`, `CompletionSpark`) in `frontend/components/motion/` with zero new dependencies.
- Added bilingual EN/HI localisation (`messages/en.json`, `messages/hi.json`, `LocaleProvider` in `app/layout.tsx`) and voice-first composer/playback (`VoiceComposer`, `VoiceButton`, `LiveWaveform`, `VoiceTimer`, `TranscriptReview`, `VoicePlayback`, `LanguageSelector`, `useVoiceRecorder`, `useSpeechPlayback`).
- Wired `VoiceComposer` and EN/HI localisation into `/intake` and `/recovery`; wired `PATCH /api/proxy/actions/{id}`, `PATCH /api/proxy/situations/{id}`, `POST`/`GET /api/proxy/situations/{id}/check-ins`, `GET /api/proxy/situations/{id}`, `CompletionSpark`, and follow-up citation rendering into `/recovery`.
- Verified live Render `persist-plan` + action completion/undo + check-ins + resolve/reopen (`201`/`200`) and `npm run lint` (0 errors), `npx tsc --noEmit` (0 errors), `npm run build` (18 routes).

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

## Phase 11E — AI Reliability & Production Hardening (2026-12-29)
- Created isolated branch `feature/ai-reliability` from `origin/feature/ai-rag` (preserving `design/reclaim-motion-v2` commits `982c844`, `d91aff1`, `047796a`).
- Hardened `backend/app/ai/providers/gemini.py` with `_post_gemini_with_retry`: max 2 retries, exponential backoff + jitter, `Retry-After` support, `GEMINI_DEADLINE_SECONDS=38.0` (< 45s downstream timeout), non-retryable `400/401/403/404/422` fast-fail, `GeminiProviderError` failure categorization, and privacy-safe structured logging (`request_id`, `model`, `status`, `retry_count`, `category`, `latency_ms`).
- Added `backend/tests/test_ai_reliability.py` (5 tests) and verified full backend suite: `backend/.venv/bin/pytest -v` -> **29 passed, 1 warning in 4.53s** (including `test_rag_30_case_evaluation_suite`).

## 2026-12-30 — Phase 11G.5: Persistent Conversational Recovery Backend (`feature/conversational-backend` — Sumit)
- Cut `feature/conversational-backend` from `origin/integration/reclaim-conversation-v1` (`ceaeaaa`, containing `df8afa5`) while keeping `feature/backend` frozen at `c535d4c`.
- Added `ConversationMessage` (`conversation_messages`) and optional nullable post-resolution feedback columns on `situations` (`helpfulness_rating`, `resolution_outcome`, `resolution_feedback`, `resolution_mood`, `resolved_at`) via single linear additive Alembic migration `9c4d8e2a1b3f` (`down_revision = f1874f62662f`).
- Implemented `GET`/`POST /api/v1/situations/{situation_id}/messages` with three-phase non-holding transactions (Phase A short commit + `db.close()` before `RemoteHTTPAIService.converse()`, Phase B outbound `/converse`, Phase C short commit with `IntegrityError` race protection), `idempotency_key` replay, `after`/`before` cursor pagination, `POST /api/v1/situations/{situation_id}/resolve`, and optional feedback on `PATCH /api/v1/situations/{situation_id}`.
- Verified `alembic heads` (`9c4d8e2a1b3f (head)`), isolated SQLite upgrade/downgrade cycle, and full backend Pytest suite (`84 passed`).

## 2026-12-30 — Phase 11G.5B: Conversational Persistence Safety Audit (`feature/conversational-backend` — Sumit)
- Added 8-point audit suite in `backend/tests/test_conversation_safety_audit.py` covering concurrent identical turns, `idempotency_key` content conflicts, `503` retry recovery, identical-timestamp deterministic ordering, `partially_resolved`/`unresolved` outcomes, optional feedback/skip, and replan preservation.
- Hardened `backend/app/services/situation_service.py` with `_turn_single_flight` (preventing duplicate concurrent AI calls), `_assert_matching_turn_content` (`409 Conflict` on key reuse with different `content`), and `_NON_RESOLVED_OUTCOMES` check keeping `"partially_resolved"`/`"unresolved"` situations `"active"` with `resolved_at=None`.
- Re-verified `alembic heads` (`9c4d8e2a1b3f (head)`) and full Pytest suite (`89 passed`) without modifying `feature/backend` (`c535d4c`) or Neon.
