# Contributing to RECLAIM

Thank you for contributing to **RECLAIM — CodeSolstice**.

## Local Setup

1. Copy the environment templates without committing real secrets:
   - `.env.example` → `.env`
   - `backend/.env.example` → `backend/.env`
   - `frontend/.env.example` → `frontend/.env.local`
2. Start local PostgreSQL with `pgvector`:
   ```bash
   make db-up
   ```
3. Start the backend and frontend in separate terminals:
   ```bash
   make dev-backend
   make dev-frontend
   ```

## Verification Before Opening a PR

Run all checks locally before pushing:

```bash
# Backend
backend/.venv/bin/alembic -c backend/alembic.ini heads
backend/.venv/bin/pytest -q

# Frontend
cd frontend
npm run lint
npx tsc --noEmit
node --test services/__tests__/*.mjs
npm run build
cd ..
git diff --check
```

## Branch & Attribution Guidelines

- Preserve original commit authorship; do not squash or rewrite shared integration history.
- See [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md) for module ownership and team roles.
