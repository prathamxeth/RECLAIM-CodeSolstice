# Evaluation

- **Phase 01 Verification:**
  - Backend: `pytest` verifies `/health` endpoint returns HTTP 200 with `status: "ok"`.
  - Frontend: `npm run lint`, `npx tsc --noEmit`, and `npm run build` verify clean TypeScript compilation and Next.js production build.
- Domain-specific evaluation metrics (RAG retrieval accuracy, latency, safety guardrails) will be defined and measured in subsequent phases.
