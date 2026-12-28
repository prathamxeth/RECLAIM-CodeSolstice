# RECLAIM — CodeSolstice

**Theme:** 04 — Worst Day Ever  
**Product Type:** Mobile-first Progressive Web App (PWA) with an integrated recovery dashboard.  
**Event:** CodeSolstice NSUT Round 2 Hackathon (Deadline: 30 December 2026, 11:59 PM IST)

## Team
- **Pratham:** Frontend, UI/UX, RAG, AI architecture and overall project integration.
- **Sumit:** Backend, database, authentication and application logic.
- **Ayush:** APIs, external services and supporting integrations.

## Tech Stack
- **Frontend:** Expo React Native (SDK 58), Expo Router, TypeScript (strict), React Native Reanimated, Expo Secure Store, AsyncStorage, Lucide React Native
- **Backend:** Python 3.12, FastAPI, Pydantic, SQLAlchemy, Alembic, Uvicorn, Pytest
- **Database & AI:** PostgreSQL, pgvector, provider-independent LLM API architecture, modular RAG structure

## Quick Start
1. Copy `.env.example` to `.env` (and `frontend/.env.example` to `frontend/.env.local`, `backend/.env.example` to `backend/.env`).
2. Start PostgreSQL + pgvector: `make db-up`
3. Start backend: `make dev-backend`
4. Start Expo dev server: `make dev-frontend` (scan QR code with Expo Go or press `i` / `a` for iOS / Android)
