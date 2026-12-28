.PHONY: help dev-frontend dev-backend db-up db-down test-backend lint-frontend build-frontend

help:
	@echo "RECLAIM — CodeSolstice Development Commands"
	@echo "  make db-up           Start PostgreSQL + pgvector via Docker Compose"
	@echo "  make db-down         Stop PostgreSQL + pgvector"
	@echo "  make dev-backend     Run FastAPI backend with Uvicorn"
	@echo "  make dev-frontend    Run Next.js frontend dev server"
	@echo "  make test-backend    Run Pytest suite"
	@echo "  make lint-frontend   Run ESLint and TypeScript type check"
	@echo "  make build-frontend  Build Next.js production bundle"

db-up:
	docker compose up -d db

db-down:
	docker compose down

dev-backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

dev-frontend:
	cd frontend && npm run dev

test-backend:
	cd backend && .venv/bin/pytest

lint-frontend:
	cd frontend && npm run lint && npx tsc --noEmit

build-frontend:
	cd frontend && npm run build
