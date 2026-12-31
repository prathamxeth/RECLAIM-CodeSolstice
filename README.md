# RECLAIM — CodeSolstice

**An evidence-grounded AI recovery companion for high-stress emergencies.**

- **Live Application:** https://reclaim-staging-jet.vercel.app
- **Event:** NSUT CodeSolstice Round 2 Hackathon (Theme 04 — *Worst Day Ever*)
- **Product Type:** Mobile-first Progressive Web App (PWA)

## CodeSolstice Round 2 Submission

- **Final Presentation:** [RECLAIM-Round-2-Final.pdf](docs/submission/RECLAIM-Round-2-Final.pdf)
- **Live Application:** https://reclaim-staging-jet.vercel.app
- **Technical Architecture:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Team Contributions:** [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md)
- **AI Usage Disclosure:** [docs/AI_DISCLOSURE.md](docs/AI_DISCLOSURE.md)
- **Evaluation Results:** [docs/EVALUATION.md](docs/EVALUATION.md)
- **Limitations:** [docs/LIMITATIONS.md](docs/LIMITATIONS.md)

---

## Problem Statement

When someone faces an acute crisis—such as banking fraud, a lost device before a deadline, or a personal safety emergency—standard search engines and generic chatbots return overwhelming, unverified, or fragmented advice. Under stress, users need calm, structured, step-by-step guidance backed by authoritative sources and adaptable when a step fails or is blocked.

## Our Solution

RECLAIM is a bilingual (English and Hindi) recovery companion that turns a chaotic situation into a structured, evidence-grounded action plan. Users can describe their situation via text or live voice, receive a prioritized recovery plan with cited sources, ask follow-up questions, record action outcomes (**Helpful**, **Didn't work**, **Blocked**, **Skip**), and trigger outcome-aware replanning without losing their progress or conversation history.

---

## Product Screenshots

| Adaptive Recovery & Replanning (Desktop) | Explicit Resolution Confirmation (Desktop) | Mobile Recovery View |
| :---: | :---: | :---: |
| ![Adaptive Recovery Desktop](docs/assets/recovery-replanned-desktop.png) | ![Explicit Resolution Confirmation](docs/assets/recovery-resolve-confirm-desktop.png) | ![Mobile Recovery View](docs/assets/recovery-mobile.png) |

*Screenshots show the recovery interface during browser acceptance with mocked API responses. Live-provider evaluation is documented separately in [Evaluation Results](docs/EVALUATION.md).*

---

## Core Capabilities

- **Responsive, Installable PWA:** Mobile-first Next.js App Router application with offline fallback and light/dark themes.
- **Bilingual Interface (EN / HI):** Full English and Hindi UI localization and voice support.
- **Text & Voice Situation Intake:** Real-time microphone waveform (`Web Audio API`), live interim transcription (`Web Speech API`), and Sarvam AI STT/TTS integration with editable drafts.
- **Hybrid RAG & Multi-Domain Classification:** Combines curated recovery knowledge (`pgvector` + `knowledge/`) with conditional Tavily live-search retrieval and Gemini structured generation.
- **Citation Provenance & Authority Ranking:** Distinguishes curated knowledge from live web sources with clickable, validated citations.
- **Outcome-Based Recovery & Adaptive Replanning:** Tracks **Helpful**, **Didn't work**, **Blocked**, and **Skipped** action outcomes with optional notes, and replans around failed or blocked steps while preserving completed history and citations.
- **Explicit Resolution & Reopening:** Checklist completion never auto-resolves a situation; users explicitly confirm resolution or choose **Continue recovery**.
- **Eight-State Spark3D Mascot:** Interactive Three.js / React Three Fiber / GSAP mascot with reduced-motion support.

---

## User Recovery Journey

1. **Welcome & Authentication:** Sign up or sign in (JWT-backed HTTP-only cookie session).
2. **Situation Intake:** Describe the situation by typing or speaking with live waveform feedback.
3. **Analysis:** Real-time SSE stages (*Understanding → Retrieving → Grounding → Organizing → Ready*).
4. **Recovery & Follow-Up:** Execute actions, record outcomes, ask follow-up questions, or trigger **Update recovery plan**.
5. **Explicit Resolution:** Confirm resolution with feedback, or reopen/continue recovery anytime.

---

## System Architecture

RECLAIM uses a four-tier architecture:

```
User -> Next.js PWA -> Next.js BFF
  /api/proxy, /api/auth/* -> FastAPI Backend -> Isolated AI/RAG Service (as needed)
  /api/ai/stream -> Isolated AI/RAG Service (FastAPI for authentication and persistence)
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full-stack, RAG pipeline, and adaptive recovery Mermaid diagrams.

---

## Technology Stack

- **Frontend:** Next.js 16.5.3 (App Router), React 19, TypeScript (strict), Tailwind CSS, Three.js / React Three Fiber, GSAP, PWA
- **Backend:** Python 3.12, FastAPI, Pydantic, SQLAlchemy, Alembic (`a4e9b2c1d703`), Pytest
- **Database & AI:** Neon PostgreSQL (`pgvector`), Google Gemini, Tavily Live Search, Sarvam AI (STT/TTS)

---

## Privacy, Safety, and Reliability

- **Not an Emergency Service:** RECLAIM distinguishes `112` emergency response from `1930` financial cyberfraud and advises contacting official emergency services for immediate physical danger.
- **Authentication & Isolation:** HTTP-only cookie sessions via Next.js BFF; untrusted user/external data fencing in AI replanning.
- **Graceful Degradation:** Curated knowledge fallback if live search is unavailable; existing recovery plans are preserved if replanning fails.
- **Hosted Demo Availability:** The Render free-tier backend and isolated AI service can experience cold starts. A reachable frontend does not guarantee that both upstream services are ready; if a request fails while they wake, wait briefly and retry.

---

## Local Installation & Environment Configuration

1. **Copy environment templates** (never commit real `.env` files):
   - `.env.example` → `.env`
   - `backend/.env.example` → `backend/.env`
   - `frontend/.env.example` → `frontend/.env.local`
2. **Start PostgreSQL + pgvector:**
   ```bash
   make db-up
   ```
3. **Configure local services and run migrations:** Follow [CONTRIBUTING.md](CONTRIBUTING.md) for dependencies. Set `BACKEND_API_URL=http://127.0.0.1:8000` in `frontend/.env.local` and configure `AI_SERVICE_URL` for your separately running AI service, with its matching `AI_SERVICE_API_KEY` if required. Verify the backend database URL points to your local database before migrating.
   ```bash
   (cd backend && .venv/bin/alembic upgrade head)
   make dev-backend
   ```
4. **Run frontend development server:**
   ```bash
   make dev-frontend
   ```

---

## Testing and Evaluation

Verified at candidate `8bb5935`:
- **Backend (`backend/.venv/bin/pytest -q`):** `125 passed, 1 warning`
- **Alembic head:** `a4e9b2c1d703 (head)`
- **Frontend ESLint (`npm run lint`):** 0 errors, 0 warnings
- **Frontend TypeScript (`npx tsc --noEmit`):** 0 errors
- **Frontend unit tests (`node --test services/__tests__/*.mjs`):** `16 passed, 0 failed`
- **Frontend production build (`npm run build`):** Passed (22 routes)

See [docs/EVALUATION.md](docs/EVALUATION.md) for live-provider timing on `2e7dd78` and test-type distinctions.

---

## Team Contributions

- **Pratham:** Frontend engineering, UI/UX, PWA architecture, Spark3D & motion system, voice composer, outcome-based recovery UI, and full-stack integration.
- **Ayush:** Hybrid RAG & live retrieval, Gemini/Tavily orchestration, multi-domain classification, citation/privacy safeguards, and outcome-aware AI replanning.
- **Sumit:** FastAPI backend, authentication & persistence, PostgreSQL & Alembic migrations, recovery lifecycle APIs, and Render/Neon infrastructure.

See [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md) for detailed attribution.

---

## Supporting Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Evaluation & Test Evidence](docs/EVALUATION.md)
- [Team Contributions](docs/CONTRIBUTIONS.md)
- [AI Tool & Provider Disclosure](docs/AI_DISCLOSURE.md)
- [Known Limitations](docs/LIMITATIONS.md)
- [Data Sources](docs/DATA_SOURCES.md)
- [Third-Party Services](docs/THIRD_PARTY.md)
- [Contributing Guide](CONTRIBUTING.md)
