# Evaluation

- **Phase 01 Verification:**
  - Backend: `pytest` verifies `/health` endpoint returns HTTP 200 with `status: "ok"`.
  - Frontend: `npm run lint`, `npx tsc --noEmit`, and `npm run build` verify clean TypeScript compilation and Next.js production build.
- Domain-specific evaluation metrics (RAG retrieval accuracy, latency, safety guardrails) will be defined and measured in subsequent phases.

## Phase 06 — RAG Retrieval & Citation Guardrail Evaluation (2026-12-29)
- `tests/test_ai_rag.py` (3/3 passed):
  - Verified all 3 curated scenarios (`lost-phone`, `laptop-crash`, `missed-train`) load with preserved metadata.
  - Verified hybrid keyword retrieval ranks the matching scenario first for each test query.
  - Verified `validate_citations()` strips fabricated/unretrieved URLs (`https://fabricated.example.com`) and retains only retrieved source citations.
- Live Gemini generation (`GEMINI_API_KEY`) and end-to-end SSE latency were not measured without a live `GEMINI_API_KEY` in the sandbox.
