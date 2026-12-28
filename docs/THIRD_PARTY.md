# Third-Party Dependencies

## Frontend
- Expo (SDK 58), React Native, Expo Router
- React Native Reanimated, React Native Gesture Handler, React Native Worklets, React Native SVG, React Native Safe Area Context, React Native Screens
- Expo Font (`@expo-google-fonts/fredoka`, `@expo-google-fonts/poppins`, `@expo-google-fonts/caveat`, `@expo-google-fonts/plus-jakarta-sans`, `@expo-google-fonts/instrument-serif`), Expo Splash Screen, Expo Haptics, Expo Linear Gradient, Expo Secure Store, AsyncStorage
- Lucide React Native, TypeScript, ESLint (`eslint-config-expo`)

## Backend
- FastAPI, Uvicorn, Starlette
- Pydantic, pydantic-settings
- SQLAlchemy, Alembic, psycopg, pgvector
- Pytest, httpx, python-dotenv

## Infrastructure
- PostgreSQL 16 + pgvector (`pgvector/pgvector:pg16` Docker image)
- GitHub Actions

## External API Services (Phase 01 Status)
- No live external APIs or LLM providers are connected in Phase 01.
- Integration foundation uses existing dependencies (`httpx`, `pydantic-settings`, browser/Node `fetch`) with environment-based configuration (`LLM_PROVIDER`, `LLM_API_KEY`, `NEXT_PUBLIC_API_URL`) prepared for Phase 02+.

## Native Networking & Storage (Phase 02 Status)
- Uses native `fetch` and `AbortController` (zero additional HTTP client dependencies).
- Designed for `expo-secure-store` via `createExpoSecureStoreAdapter()` in `frontend/services/auth.ts` (to be wired when Pratham's Expo migration checkpoint is merged).
- Configured via `EXPO_PUBLIC_API_BASE_URL` (never storing private API keys or LLM secrets in `EXPO_PUBLIC_*` variables).

## LLM Provider Integration (Phase 03)
- **Google Gemini REST API** (`https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, default model `gemini-2.5-flash`), called server-side only via `httpx` with `x-goog-api-key` header from `LLM_API_KEY` / `GEMINI_API_KEY` (`SecretStr`).
