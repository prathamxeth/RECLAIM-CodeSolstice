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
