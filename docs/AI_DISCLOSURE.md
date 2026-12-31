# AI Disclosure

## Phase 01 — Project Foundation (2026-12-28)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Low)) was used to scaffold the repository structure, configuration files, FastAPI health endpoint, CI workflow, and initial documentation templates.
- No LLM provider or RAG pipeline has been integrated into the application runtime yet.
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

## Phase 06 — RECLAIM RAG Pipeline & SSE Events (2026-12-29)
- Implemented `backend/app/ai/` (`rag/chunker.py`, `retrieval/hybrid.py`, `providers/gemini.py`, `guardrails/validator.py`, `rag/pipeline.py`) and `backend/app/api/ai_rag.py` (`/api/v1/ai/health`, `/api/v1/ai/analyze`, `/api/v1/ai/analyze/stream`).
- Updated `frontend/components/AnalysisPixelMatrix.tsx` to the 7×7 pixel-cross patterns from `reclaim-rag-motion.html`.

## Spark Emotional Companion Integration (2026-12-29)
- Implemented controllable SVG + Motion Spark companion (`SparkAvatar`, `SparkFace`, `SparkBody`, `SparkAntenna`, `SparkMoodPicker`, `SparkCheckIn`, `SparkReflection`) with 12 moods and 8 operational activities, `prefers-reduced-motion` support, and deterministic context-aware acknowledgments (`lib/sparkMotion.ts`, `lib/emotionalSupport.ts`).
- Integrated Spark into `/`, `/intake`, `/analysis`, `/recovery` (including one-step-at-a-time view for `anxious`/`overwhelmed`), and `/dashboard`.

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

## Phase 11G.5 — Persistent Conversational Recovery Backend (`feature/conversational-backend`, 2026-12-30)
- **AI Assistant Used:** Antigravity assisted Sumit with implementing `ConversationMessage`, optional post-resolution feedback columns on `situations`, single additive Alembic migration `9c4d8e2a1b3f` (`down_revision = f1874f62662f`), `RemoteHTTPAIService.converse()`, three-phase non-holding-transaction `GET`/`POST /api/v1/situations/{situation_id}/messages`, `POST /api/v1/situations/{situation_id}/resolve`, and `backend/tests/test_conversation.py`.
- **Verification Performed:**
  - Verified isolated SQLite Alembic `upgrade head` (`9c4d8e2a1b3f`), `downgrade f1874f62662f`, and re-`upgrade head` (zero production/staging DB access).
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/`: `84 passed` (covering `401`, cross-user `404`, `extra="forbid"` `422`, zero open DB transaction during AI I/O, `503` user-turn preservation + idempotent replay, `IntegrityError` uniqueness guard, cursor pagination, and optional post-resolution feedback/skip).

## Phase 11G.5B — Conversational Persistence Safety Audit (`feature/conversational-backend`, 2026-12-30)
- **AI Assistant Used:** Antigravity assisted Sumit with writing the 8-point safety audit suite (`backend/tests/test_conversation_safety_audit.py`) and applying minimal isolated fixes in `backend/app/services/situation_service.py` (`_turn_single_flight` concurrency lock, `_assert_matching_turn_content` `409 Conflict`, and `_NON_RESOLVED_OUTCOMES` active-status guard).
- **Verification Performed:**
  - Ran `.\.venv\Scripts\pytest.exe -v` in `backend/` and `.\.venv\Scripts\alembic.exe heads`: `89 passed` (zero migrations added; `9c4d8e2a1b3f (head)` untouched).
