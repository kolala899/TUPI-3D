# CardioRenal 3D Pharmacology Lab

An interactive teaching lab for cardiorenal physiology and clinical pharmacology:

- **Whole 3D human body** (female or male), with every organ selectable, Anatomy (glass body) and Lifelike views, body-system layers, findings placed on the right organ.
- **Gross morphology**: every condition deforms the organ it sits on — concentric LVH thickens the wall around a slit cavity, a dilated LV goes globular, the CKD kidney shrinks and turns granular, the congested liver grows downward with a rounded edge, the stiff aorta unfolds, the IVC distends or collapses to a slit, a lower lobe is compressed by its effusion, a neuropathic ulcer is a punched-out crater with a rolled rim. Each finding carries the matching gross-pathology description, and a Morphology control (Off/×1/×2/×3) sets the exaggeration. See `src/deform.ts`.
- **Detailed heart, brain, glomerulus and nephron models** that respond live to a reduced-order cardiorenal simulator (Guyton-type volume control, glomerular haemodynamics, RAAS/SNS).
- **10-year disease timeline** showing nephron loss on and off treatment.
- **Pharm window**: dose-dependent PK/PD for nine drug classes. It shows the concentration–time curve in this patient, the ADME journey, dose–response for benefit against harm, the mechanism chain, adverse-effect risk, interactions and condition-specific notes.
- **Case, Study guide, Quiz, Outcomes and Progress** tabs. Four built-in cases work offline; an AI tutor (Google Gemini) writes new cases from a typed scenario and answers questions.

> Teaching model only. Not a clinical or dosing tool.

---

> **Moving this to GitHub?** See [TRANSFER.md](TRANSFER.md) — this folder is already a git
> repository with its first commit, so it is one `git push` away from your account.

## 1. Run it on your computer

Requirements: Node.js 20 or newer.

```bash
npm install
cp .env.example .env          # then paste your Gemini key into GEMINI_API_KEY
npm run dev                    # http://localhost:3000
```

Without a key, everything works except the AI scenario writer and tutor. The built-in cases, 3D body, simulator and pharmacology window run fully offline.

Production build and server (the API key stays on the server):

```bash
npm run build
GEMINI_API_KEY=your_key npm start   # http://localhost:8080
```

## 2. Put it on GitHub

1. Create a new repository on GitHub (private or public).
2. Upload the **contents** of this folder, not the zip. Either drag the files into "Add file → Upload files", or run:
   ```bash
   git init && git add . && git commit -m "CardioRenal 3D Pharmacology Lab"
   git branch -M main
   git remote add origin https://github.com/<you>/cardiorenal-3d-pharmacology-lab.git
   git push -u origin main
   ```
3. `.env` is git-ignored. **Never commit your API key.**

### Optional: free static site on GitHub Pages
In the repository go to Settings → Pages → Source: **GitHub Actions**. The included workflow (`.github/workflows/pages.yml`) builds and publishes on every push to `main`.

On Pages the AI features are off, because a static site cannot keep a secret. Everything else works.

## 3. Open it in Google AI Studio

1. In Google AI Studio, open **Build**, then choose **Import from GitHub** and pick the repository. Alternatively, upload the folder or zip if your account offers that.
2. Paste the prompt from `AI_STUDIO_PROMPT.md` into the AI Studio chat. It tells the AI Studio agent how this project is wired, so it keeps the code intact.
3. AI Studio's preview supplies the Gemini key itself. When you **Deploy/Publish** (Cloud Run), set `GEMINI_API_KEY` as a secret or environment variable on the service.

## 4. Deploy the full version (with AI) on Google Cloud Run

```bash
gcloud run deploy cardiorenal-lab --source . --region europe-west1 \
  --allow-unauthenticated --set-env-vars GEMINI_MODEL=gemini-flash-latest \
  --set-secrets GEMINI_API_KEY=gemini-key:latest
```

The `Dockerfile` builds the app and runs `server/index.mjs`. That server:
- serves the static files;
- proxies the AI tutor to Gemini with the key kept server-side;
- limits each IP to `AI_RATE_PER_MIN` AI requests per minute (default 20).

The same container runs on Render, Railway, Fly.io or any Docker host.

---

## Project layout

```
index.html                 entry page (Tailwind via CDN)
src/main.tsx               React root
src/App.tsx                layout, tabs, timeline, wiring
src/model.ts               cardiorenal simulator (dose-level aware)
src/pkpd.ts                PK/PD engine + drug monographs (9 classes)
src/pharmUI.tsx            Pharm window
src/guide.tsx              scenario writer, study guide, quiz, tutor
src/atlasUI.tsx            atlas panel, organ chip, body toolbar
src/atlasCatalog.ts        organ descriptions and findings catalogue
src/deform.ts              gross-morphology engine: each finding's pathologist's
                           description + the mesh deformation it produces
src/scenes.ts, body.ts,
src/organs.ts, anatomy.ts  three.js scenes (body, heart, brain, glomerulus, nephron)
src/atlasM.ts, atlasF.ts,
src/anatomyHeart.ts,
src/anatomyBrain.ts        pack headers only (~25 KB each): part names, offsets, bounds
src/packs.ts               fetches and inflates the mesh packs at start-up
public/anatomy/*.pack.bin  the meshes themselves (6.1 MB total, gzip + delta coded)
src/reusable/              UI kit + browser shims (state in localStorage,
                           report download, Gemini AI client)
server/index.mjs           production server + Gemini proxy (no dependencies)
Dockerfile                 Cloud Run / container build
```

### Anatomy assets and project size
The scan-derived meshes are **not** bundled into the JavaScript. They ship as four compressed
binaries in `public/anatomy/` (2.1 MB female atlas, 2.0 MB male atlas, 0.9 MB heart, 1.0 MB
brain) and are fetched once at start-up behind a progress bar, then cached by the browser.
That keeps the repository at ~6.5 MB, the JS bundle at ~5 MB, and every source file under
25 KB — which is what makes the project comfortable to import into Google AI Studio, view on
GitHub and edit in any editor.

- Commit `public/anatomy/*.pack.bin` with the code; Vite copies `public/` into `dist/` verbatim, so no build step is needed for them. Git LFS is not required.
- To host the meshes elsewhere (CDN, Cloud Storage), set `VITE_ANATOMY_URL=https://…/anatomy/` at build time; the app then fetches them from there and the deployed bundle is under 6 MB.
- Each file is `gzip(delta-coded quantised mesh pack)`. `src/packs.ts` inflates it with the browser's `DecompressionStream` and reverses the delta coding; the result is byte-identical to the original pack. The `.bin` extension is deliberate — a `.gz` name makes some hosts set `Content-Encoding` and decompress it behind your back (the loader tolerates that too).

### Behaviour that differs from the Co-scientist version
- Saved state (the case, prescription, progress and quiz scores) lives in the browser's **localStorage**, one device at a time. To clear it, click "Reset saved state" on the error screen, or clear the site data.
- "Save case report" downloads a Markdown file.
- The AI tutor uses **Google Gemini** instead of the Co-scientist AI. The default model is `gemini-flash-latest`; set `GEMINI_MODEL` to pin a specific model.

### Environment variables
| Variable | Where | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | server (and `npm run dev`) | Gemini API key from https://aistudio.google.com/apikey |
| `GEMINI_MODEL` | server / build | Model id (default `gemini-flash-latest`) |
| `AI_RATE_PER_MIN` | server | Per-IP AI request limit |
| `BASE_PATH` | build | Sub-path, e.g. for GitHub Pages |
| `AI_SERVER_URL` | dev | Forward `/api` to a running server |
| `EMBED_GEMINI_KEY` | build | `true` puts the key in the browser bundle. Only for private builds. |

## Licence and attribution
See `ATTRIBUTION.md`. The anatomical meshes are derived from CC BY 4.0 and CC BY-SA 2.1 JP sources. Keep that file with any copy or deployment.
