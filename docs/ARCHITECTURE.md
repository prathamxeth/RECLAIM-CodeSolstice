# Architecture — RECLAIM (CodeSolstice)

## Overview
RECLAIM is a mobile-first Progressive Web App (PWA) with an integrated recovery dashboard, built for CodeSolstice NSUT Round 2 (Theme 04 — Worst Day Ever).

## System Components (Phase 01 Foundation)
- **Frontend (`frontend/`)**: Mobile-first Next.js App Router PWA with React, TypeScript (strict), Tailwind CSS, Motion for React, web manifest (`app/manifest.ts`), and safe app-shell service worker (`public/sw.js`). Previous native Expo React Native work is archived on `archive/native-expo`.
- **Backend (`backend/`)**: Python 3.12, FastAPI, Pydantic, SQLAlchemy, Alembic, Uvicorn, Pytest.
- **Database (`docker-compose.yml`)**: PostgreSQL 16 with `pgvector` extension.
- **AI / RAG (`backend/app/ai/`)**: Modular placeholders for `rag/`, `retrieval/`, `prompts/`, `providers/`, and `guardrails/` (provider-independent LLM API architecture; no provider integrated in Phase 01).
