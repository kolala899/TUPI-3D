# Prompt to paste into Google AI Studio after importing

Copy everything below the line into the AI Studio Build chat.

---

This repository is a complete, working React 19 + Vite + TypeScript + three.js app called **CardioRenal 3D Pharmacology Lab**. Please keep the existing code and behaviour. Do not rewrite or "simplify" the app.

How it is wired:
- `src/App.tsx` is the root UI. `src/model.ts` is the cardiorenal simulator. `src/pkpd.ts` holds the PK/PD engine and drug monographs. `src/scenes.ts` and `src/body.ts` render the 3D scenes.
- The anatomical meshes are **not** in the source. `src/atlasM.ts`, `src/atlasF.ts`, `src/anatomyHeart.ts` and `src/anatomyBrain.ts` hold only each pack's header (part names, offsets, bounds, ~25 KB each); the meshes themselves are the four compressed binaries in `public/anatomy/*.pack.bin` (6.1 MB total). `src/packs.ts` fetches and inflates them once at start-up, before the app renders. Keep those files, keep them in `public/`, and do not try to inline, re-encode or "optimise" them — the app will not render without them. If you host them elsewhere, set `VITE_ANATOMY_URL`.
- `src/reusable/` is a small UI kit. `src/reusable/ai.ts` is the only AI entry point. It exposes `anthropicComplete(params)` and `anthropicStream(params, onChunk)`; the names are historical, and both call **Gemini**. It first tries `POST /api/ai` (the Node server in `server/index.mjs`). If that endpoint is not there, it calls the Gemini REST API directly with the key injected at build time as `__GEMINI_KEY__` (see `vite.config.ts`, which reads `GEMINI_API_KEY`).
- State persists in localStorage (`src/reusable/useAppState.ts`).
- Tailwind is loaded from the CDN in `index.html`.

What I would like you to do:
1. Install the dependencies and run the app in the preview. Confirm that the 3D body renders, the Case, Pharm and Outcomes tabs work, and that the built-in cases open.
2. Make the AI tutor work in your preview with your managed Gemini key. If your environment exposes the key as `process.env.GEMINI_API_KEY` or `process.env.API_KEY`, map it to `__GEMINI_KEY__` in `vite.config.ts`, or switch `src/reusable/ai.ts` to the `@google/genai` SDK. Keep the same two exported functions and the same streaming behaviour.
3. For deployment to Cloud Run, keep the key server-side: use the existing `Dockerfile` and `server/index.mjs`, with `GEMINI_API_KEY` set as a secret. Do not ship the key in the public browser bundle.
4. Do not remove the attribution text in the app or `ATTRIBUTION.md`, or the "teaching model, not a clinical tool" notices.
