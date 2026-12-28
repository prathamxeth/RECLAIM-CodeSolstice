.PHONY: help dev-frontend dev-backend db-up db-down test-backend lint-frontend

help:
	@echo "RECLAIM — CodeSolstice Development Commands"
	@echo "  make db-up           Start PostgreSQL + pgvector via Docker Compose"
	@echo "  make db-down         Stop PostgreSQL + pgvector"
	@echo "  make dev-backend     Run FastAPI backend with Uvicorn"
	@echo "  make dev-frontend    Start Expo React Native dev server"
	@echo "  make test-backend    Run Pytest suite"
	@echo "  make lint-frontend   Run TypeScript type check and ESLint"

db-up:
	docker compose up -d db

db-down:
	docker compose down

dev-backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

dev-frontend:
	cd frontend && npx expo start

test-backend:
	cd backend && .venv/bin/pytest

lint-frontend:
	cd frontend && npx tsc --noEmit && npm run lint
