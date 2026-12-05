# MathBot

Photograph a math problem and get a worked, step-by-step solution written like a teacher's
notebook: each line of working, the teacher's red margin note, cross-cancelling drawn as cancel
strokes, the answer boxed, and a plain-English "why" under each step for the parent. Above the
working, a short "How to solve" box gives the general method for that kind of problem, quick to
review before sitting down to help. Fractions,
geometry, algebra, word problems: anything Claude can read from the photo.

The app around the solutions is styled as graph paper under a phone camera, with pencil yellow
for the next action. Red appears only as the teacher's pen on the solution pages and on errors.

Built for parents who homeschool, for the moments when the answer key gives the answer but not
the path to it. It is a PWA (progressive web app): a web page that Android can install to the home
screen and open like an app.

## Quick start

```bash
pnpm run setup   # checks Node 22, installs, enables the git hooks
pnpm dev         # http://localhost:5173
```

Open Settings in the app and paste an Anthropic API key (create one in the Claude Console at
platform.claude.com). Each photo costs a few cents to a few tens of cents on that key.

It's live at https://alteonsolutions.github.io/MathBot/. To install it, open that in Chrome on an
Android phone, then **⋮ → Install app**. CI republishes it on every push to `main` that passes
the gate (`docs/hosting.md`).

## How it works

1. The in-app camera (`src/ui/camera.ts`) shows a centred box, like a QR scanner, and sends only
   what is inside it; the box is resized by dragging a corner. It picks a back camera that can
   autofocus (skipping a fixed-focus wide-angle lens), keeps it focusing, and focuses where the
   parent taps; the rules are in `src/lib/cameraFocus.ts`. Where the browser won't open the
   camera (no HTTPS, permission off), the phone's own camera app is offered instead. A gallery
   photo is sent whole. `src/ui/photo.ts` scales the photo to 2048 px on the long edge as JPEG.
2. `src/lib/solve.ts` sends it straight from the browser to the Claude API with the user's key.
   The **answer pass** (Claude Haiku 5.5 by default, low effort) returns the working with short
   red margin notes and the answer. While it is written the photo stays up with a scan line; once
   the whole reply is in, the paper is written onto the screen one line at a time at a steady
   pace. That is the whole result screen: the answer is boxed on the last line of the paper. The **explanation pass**
   (same model, medium effort) runs only when the parent taps "Explain each step", and adds a
   "How to solve" line at the top of the paper, a why per line, a check, student-work feedback
   and a tip; `mergeExplanation` in `src/lib/solution.ts`
   matches them to the lines. Both replies are constrained to JSON schemas in
   `src/lib/solution.ts`, and the prompts are in `src/lib/prompt.ts`. On Opus and Sonnet, the
   API's server-side fallback re-runs a declined request on another model.
3. Math in the reply is a small LaTeX subset (`\frac`, `\cancelto`, `\boxed`, `^`, `\sqrt`, …).
   `src/lib/mathMarkup.ts` parses it and `src/lib/renderMath.ts` draws it as handwriting on ruled
   paper. KaTeX was rejected because it draws in typeset fonts.
4. The solution and a thumbnail go into the last 20 entries of "Recent", in localStorage on the
   device, as soon as the answer arrives, and are updated if the parent later asks for the
   explanation.

There is no server. The service worker caches the app so it opens offline; solving needs a
connection.

## Layout

| Path                              | What it is                                                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `index.html`                      | The five screens: home, preview, working, result, settings                                                         |
| `src/main.ts`                     | Entry point: styles, service worker, start                                                                         |
| `src/ui/`                         | DOM wiring: screen flow (`app.ts`), notebook layout (`notebook.ts`), photo resize (`photo.ts`)                     |
| `src/lib/`                        | Pure logic, no DOM: prompt, API call, schema, math parser and renderer, storage                                    |
| `test/lib/`                       | Vitest tests mirroring `src/lib/`                                                                                  |
| `public/icons/`                   | App icons, generated from `docs/icons/icon.svg` by `pnpm icons`                                                    |
| `scripts/`                        | `setup.mjs`, `render-icons.mjs`                                                                                    |
| `docs/`                           | Hosting (GitHub Pages), icon source                                                                                |
| `.claude/skills/frontend-design/` | Anthropic's frontend-design skill (v1.1.1, Apache 2.0), kept as published. Claude Code loads it for UI design work |

## Commands

| Command          | Does                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `pnpm run setup` | Fresh-clone setup                                                                        |
| `pnpm dev`       | Dev server, also reachable from a phone on the same Wi-Fi                                |
| `pnpm run gate`  | Typecheck, lint, format check, tests, production build. Run before calling anything done |
| `pnpm run build` | Production build into `dist/`                                                            |
| `pnpm preview`   | Serve `dist/`                                                                            |
| `pnpm icons`     | Regenerate the PNG icons from the SVG                                                    |

Decisions and their reasons are in `DECISIONS.md`; where things stand is in `STATUS.md`.
