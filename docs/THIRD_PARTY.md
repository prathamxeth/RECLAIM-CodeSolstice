# Third-Party Dependencies

## Frontend
- Next.js (`16.5.3`), React (`19.3.1`), React DOM (`19.3.1`)
- TypeScript, Tailwind CSS (`4.3.3`), `motion` (`^15.0.3`), ESLint (`eslint-config-next`), Prettier
- Google Fonts: `Instrument Serif`, `Inter`, `Oswald` (via `next/font/google`)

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

## BFF Networking & Storage (PWA Integration)
- Uses same-origin browser `fetch` and `AbortController` against the Next.js BFF proxy (`/api/proxy/*`, `/api/auth/*`) with HttpOnly cookies managed server-side by `frontend/lib/bffAuth.ts` (zero browser-stored credentials, zero `NetInfo`).
- Server-only `BACKEND_API_URL` configures the upstream FastAPI target (never storing private API keys or LLM secrets in `NEXT_PUBLIC_*` variables).

## LLM Provider Integration (Phase 03)
- **Google Gemini REST API** (`https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, default model `gemini-2.5-flash`), called server-side only via `httpx` with `x-goog-api-key` header from `LLM_API_KEY` / `GEMINI_API_KEY` (`SecretStr`).
