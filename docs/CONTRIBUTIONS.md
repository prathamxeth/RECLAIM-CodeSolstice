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
