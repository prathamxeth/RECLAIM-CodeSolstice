# AI Disclosure

## Phase 01 — Project Foundation (2026-12-28)
- An AI coding assistant (Antigravity / Gemini Hydrogen (Low)) was used to scaffold the repository structure, configuration files, FastAPI health endpoint, CI workflow, and initial documentation templates.
- No LLM provider or RAG pipeline has been integrated into the application runtime yet.
## Phase 02A–02K — Native Expo React Native Migration & Motion System (2026-12-28)
- Migrated `frontend/` from Next.js/PWA to native-first Expo React Native (SDK 58) with Expo Router and TypeScript.
- Motion reference: *"Notes app onboarding whose mascot shrinks into the header"*, designed by Nikk Badlani (`@nikkbadlani` on X), found on `movin.design` (`https://movin.design/video/notes-app-with-orange-mascot/`). Note: External movin.design URLs were not directly fetched in the sandbox; motion timings, easings, and choreography were implemented from the provided specification.
- An AI coding assistant (Antigravity / Gemini Hydrogen (Low)) was used to generate the `ReclaimMascot` SVG/Reanimated component, `onboarding.tsx` motion choreography, `home.tsx` recovery dashboard, `ChecklistItemRow.tsx`, `recoveryStorage.ts`, and branding PNGs.
- No LLM provider, RAG pipeline, or backend API calls were integrated in this phase.

## Phase 03.1 — Home Dashboard (2026-12-28)
- Implemented the native Home Dashboard (`app/home.tsx`) with `Plus Jakarta Sans` + `Instrument Serif Italic` editorial header, peeking `ReclaimMascot`, `AnimatedInputBar`, `SegmentedControl`, `CircularProgressRing`, `DisclosureSources`, and `ToastBanner` (adapted from Reacticx interaction patterns using existing Reanimated/SVG/Haptics primitives).

## Brand Asset Reset (2026-12-29)
- Replaced starter/placeholder icons with production RECLAIM mascot and adaptive icon assets (`frontend/assets/branding/`) derived from the authoritative RECLAIM brand board, centralized in `frontend/constants/branding.ts`.

## Phase 00 — Strategic Reset to Next.js PWA (2026-12-29)
- Archived native Expo React Native work to `archive/native-expo` and rebuilt `frontend/` as a clean Next.js App Router PWA (`app/manifest.ts`, `public/sw.js`, `app/offline/page.tsx`, `ServiceWorkerRegister.tsx`) with `motion` and `prettier`.
- Preserved approved mascot source assets in `frontend/public/mascot/`.
