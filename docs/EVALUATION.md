# Evaluation & Verification Evidence

**Final Candidate:** `8bb5935ce5b0ba7f517e3702e7e9991fbc23f10c` (`8bb5935`)

---

## 1. Automated Verification Gates (at `8bb5935`)

| Check | Command | Result |
| :--- | :--- | :--- |
| Backend Test Suite | `backend/.venv/bin/pytest -q` | **125 passed**, 1 warning |
| Alembic Head | `backend/.venv/bin/alembic -c backend/alembic.ini heads` | `a4e9b2c1d703 (head)` |
| Frontend ESLint | `npm run lint` | **0 errors, 0 warnings** |
| Frontend TypeScript | `npx tsc --noEmit` | **0 errors** |
| Frontend Unit Tests | `node --test services/__tests__/*.mjs` | **16 passed, 0 failed** |
| Production Build | `npm run build` | **Passed** (22 routes) |
| Diff Hygiene | `git diff --check` | **Clean** |

---

## 2. Live RAG Acceptance (Predecessor Commit `2e7dd78`)

Targeted live-provider acceptance was executed against actual Gemini + Tavily services on `2e7dd78`:

- **Banking fraud:** `PASS` (`4.4304s`)
- **Multi-domain crisis:** `PASS` (`4.5502s`)
- **Personal safety:** `PASS` (`6.8844s`)
- **Average response time:** `~5.29s` (`3/3` targeted scenarios passed)

Subsequent commit `8bb5935` introduced the verified emergency wording correction distinguishing `112` emergency response from `1930` financial cyberfraud.

> **Scope Note:** These 3 targeted live-provider scenarios verify end-to-end integration and response quality on representative cases; they are not a broad statistical benchmark and do not imply universal reliability.

---

## 3. Mocked-Provider & Manual Browser Verification

- **Outcome-Lifecycle Playwright Acceptance (mocked APIs, local production build at `fcef6f1`):** Passed (`ALL_28E_BROWSER_CHECKS_PASSED`), verifying **Helpful** / **Didn't work** outcomes, `outcome_note` reload persistence, failed/retry replanning, explicit resolution confirmation, and **Continue recovery**.
- **Staging HTTP Smoke Checks (`https://reclaim-staging-jet.vercel.app`):** Verified `GET /` (`200`), `GET /login` (`200`), and `GET /api/auth/me` (`401` unauthenticated).
