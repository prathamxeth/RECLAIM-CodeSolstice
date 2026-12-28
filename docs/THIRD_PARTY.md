# Third-Party Dependencies

## Frontend
- Next.js, React, React DOM
- TypeScript, Tailwind CSS
- ESLint, Prettier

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
