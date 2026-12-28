# AI Disclosure

## Phase 01 — Project Foundation (2026-12-28)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Low)) was used to scaffold the repository structure, configuration files, FastAPI health endpoint, CI workflow, and initial documentation templates.
- No LLM provider or RAG pipeline has been integrated into the application runtime yet.
## Phase 02 — Frontend Foundation & Design System (2026-12-28)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Low)) was used to implement the Neo-Retro Editorial design system, responsive `AppShell` and `RetroWindow` components, landing page (`/`), crisis-intake page (`/intake`), and PWA manifest/icons (`icon.svg`, `icon-192.png`, `icon-512.png`).
- No LLM provider, RAG pipeline, or backend API calls were integrated in this phase.
- All code was verified via `npm run lint`, `npx tsc --noEmit`, `npm run build`, and live browser inspection on desktop (1280px) and mobile (360px).
