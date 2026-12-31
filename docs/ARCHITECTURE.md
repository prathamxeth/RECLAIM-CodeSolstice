# RECLAIM System Architecture

## 1. Full-Stack Architecture

```mermaid
flowchart LR
  User["User (Browser / PWA)"] -->|"HTTPS"| NextPWA["Next.js 16 PWA (Vercel)"]
  NextPWA -->|"Same-origin /api/*"| NextBFF["Next.js BFF (/api/auth, /api/proxy, /api/ai/stream, /api/voice)"]
  NextBFF -->|"JWT + REST / SSE"| FastAPI["FastAPI Backend (Render)"]
  NextBFF -->|"STT / TTS"| Sarvam["Sarvam AI"]
  FastAPI -->|"SQLAlchemy / Alembic"| NeonDB[("Neon PostgreSQL + pgvector")]
  FastAPI -->|"Internal AI API"| AIService["Isolated AI / RAG Service (Render)"]
  AIService -->|"Curated Retrieval"| Knowledge[("Curated Knowledge Base")]
  AIService -->|"Structured Generation"| Gemini["Google Gemini"]
  AIService -->|"Conditional Live Search"| Tavily["Tavily Search"]
```

---

## 2. Hybrid RAG Processing Pipeline

```mermaid
flowchart TD
  Input["Situation Input"] --> Classify["Safety & Domain Classification"]
  Classify --> Domains["Primary & Secondary Domains"]
  Domains --> Curated["Curated Knowledge Retrieval (pgvector)"]
  Domains --> LiveSearch["Conditional Live Retrieval (Tavily)"]
  Curated --> Rank["Relevance & Authority Ranking"]
  LiveSearch --> Rank
  Rank --> Context["Context Construction & Untrusted-Data Fencing"]
  Context --> Generate["Gemini Structured Generation"]
  Generate --> Validate["Citation Validation & Provenance Tagging"]
  Validate --> Plan["Evidence-Grounded Recovery Plan"]
```

---

## 3. Adaptive Recovery Lifecycle

```mermaid
flowchart TD
  Sit["Active Situation"] --> InitPlan["Initial Recovery Plan"]
  InitPlan --> Attempt["Action Attempt"]
  Attempt --> Outcome{"User Outcome"}
  Outcome -->|"Helpful (completed)"| CheckResolve{"User Ready?"}
  Outcome -->|"Didn't work (failed)"| Replan["Update Recovery Plan (Adaptive Replanning)"]
  Outcome -->|"Blocked"| Replan
  Outcome -->|"Skipped"| CheckResolve
  Replan --> Attempt
  CheckResolve -->|"Continue"| Attempt
  CheckResolve -->|"Mark as resolved"| Confirm["Explicit Resolution Confirmation"]
  Confirm -->|"Confirmed: resolved"| Resolved["Resolved Situation"]
  Confirm -->|"Continue recovery / Partial / Unresolved"| Sit
```

> **Note:** Completing all checklist items never automatically resolves a situation; explicit user confirmation via `POST /api/v1/situations/{id}/resolve` is required.
