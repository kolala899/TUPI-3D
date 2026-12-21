# Moving this app to GitHub

Everything the app needs is in this one folder, and it is **already a git repository with one
commit** (`Initial commit: CardioRenal 3D Pharmacology Lab`). Nothing has to be rearranged,
re-encoded or built first — you only have to point it at a repository of yours and push.

Nothing in here is tied to Co-scientist: no API keys, no absolute paths, no private packages.
The folder is 6.6 MB, the largest file is 2.1 MB, and there are 75 files — far inside GitHub's
limits (100 MB per file) and Google AI Studio's (100 MB import, 250 MB publish), so no Git LFS
and no splitting is needed.

---

## 1. The fastest route — GitHub CLI (one command)

If you have `gh` installed and signed in (`gh auth login`):

```bash
cd cardiorenal-3d-pharmacology-lab
gh repo create cardiorenal-3d-pharmacology-lab --public --source=. --remote=origin --push
```

That creates the repository under your account and pushes this commit to it. Use `--private`
instead of `--public` if you would rather keep it closed for now.

## 2. The ordinary route — create the repo on github.com, then push

1. Go to <https://github.com/new>. Name it `cardiorenal-3d-pharmacology-lab`. **Do not** tick
   "Add a README", "Add .gitignore" or "Choose a licence" — this folder already has them, and
   an initialised repo makes the first push conflict.
2. Then, in a terminal:

```bash
cd cardiorenal-3d-pharmacology-lab
git remote add origin https://github.com/<your-username>/cardiorenal-3d-pharmacology-lab.git
git branch -M main
git push -u origin main
```

If git asks for a password, use a personal access token (Settings → Developer settings →
Personal access tokens), not your account password.

## 3. No terminal at all — drag and drop

On a new, empty repository page choose **uploading an existing file**, then drag in the
*contents* of this folder (not the folder itself). Two cautions with this route:

- The web uploader skips dot-folders, so `.github/workflows/pages.yml` (the GitHub Pages
  deploy) and `.gitignore` will not come across. Add them afterwards with "Add file → Create
  new file" if you want Pages deployment.
- Keep `public/anatomy/` and its four `.pack.bin` files. Without them the 3D body, heart and
  brain do not render.

## 4. Straight into Google AI Studio

In AI Studio Build, open the **+** menu in the prompt box → **Import from GitHub**, and give it
the repository URL from step 1 or 2. Then paste the text of `AI_STUDIO_PROMPT.md` into the
chat; it tells the agent how the app is wired and, in particular, to leave the mesh packs in
`public/anatomy/` alone.

You can also import this folder directly (**Import code → Upload folder**) without GitHub.

---

## What you are transferring

```
cardiorenal-3d-pharmacology-lab/
├── index.html                 Vite entry page (Tailwind from CDN)
├── package.json               React 19, Vite 8, three.js, plotly — nothing private
├── vite.config.ts             reads GEMINI_API_KEY for local dev
├── tsconfig.json
├── Dockerfile, .dockerignore  Cloud Run / container build
├── server/index.mjs           static server + /api/ai proxy that keeps the key server-side
├── .github/workflows/pages.yml  GitHub Pages deploy on push to main
├── .env.example               copy to .env and add your Gemini key
├── README.md                  how to run, build, deploy
├── AI_STUDIO_PROMPT.md        paste into AI Studio after importing
├── ATTRIBUTION.md             HuBMAP / BodyParts3D anatomy credits and licences
├── TRANSFER.md                this file
├── docs/                      screenshots and notes
├── public/anatomy/*.pack.bin  the anatomical meshes (6.1 MB, four files)
└── src/                       all application code (largest file 73 KB)
```

### Before you make it public, decide two things

- **A licence.** There is no `LICENSE` file, because the choice is yours. Note that the
  anatomy is third-party: HuBMAP reference organs are CC BY 4.0 and the BodyParts3D meshes are
  CC BY-SA 2.1 JP, so a share-alike obligation applies to those assets — `ATTRIBUTION.md` sets
  out exactly which parts come from where.
- **The Gemini key.** `.env` is git-ignored and no key is committed. For a deployed site, set
  `GEMINI_API_KEY` as a secret and serve through `server/index.mjs` (as the `Dockerfile` does)
  rather than building the key into the browser bundle.

### Checking it works after the move

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm start   # production build on http://localhost:8080
```

The 3D body, the simulator, the pharmacology window and the four built-in cases run with no
key at all; only the AI tutor and AI-written cases need `GEMINI_API_KEY`.

---

## 5. Using GitHub Copilot on the repository

Copilot works on any repository you own, public or private, on every plan including Copilot
Free — in the editor, in Copilot Chat on github.com, and for code review. The **coding agent**
(assigning an issue to Copilot so it opens a pull request on its own) needs a paid plan:
Copilot Pro, Pro+, Business or Enterprise. Pro is free for verified students, teachers and
maintainers of popular open-source projects.

This repository already carries `.github/copilot-instructions.md`, which GitHub reads
automatically and prepends to every Copilot request on the repo. It tells Copilot what the app
is, how the files fit together, and the rules that matter here — above all never to touch
`public/anatomy/*.pack.bin` or inline the mesh data back into the source, which is exactly the
"optimisation" an assistant is otherwise likely to attempt. Edit that file as the project
changes; it is the cheapest way to keep Copilot's suggestions in line.

Two practical notes for this codebase: the `.pack.bin` meshes are binary, so Copilot ignores
them and they cost you nothing in context; and the source files are now all under 75 KB, which
is what lets Copilot Chat read a whole file at once.
