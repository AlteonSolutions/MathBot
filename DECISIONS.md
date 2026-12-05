# Decisions

Newest first. A change to a decision **supersedes** it — add a new entry, never edit or delete the
old one. Entry format:

```
### YYYY-MM-DD – <the decision in one imperative line>
**Context.** What forced the choice.
**Decision.** What we are doing.
**Rejected.** What we are not doing, and why.
**Consequence.** What this costs or constrains. Supersedes: <date, or "none">.
```

---

### 2026-12-05 – Reveal the finished answer line by line instead of drawing it as it streams

**Context.** Drawing the working as it streamed felt uneven: lines arrived whenever the model finished them, in bursts and pauses. Solving was now fast enough that the user preferred to wait for the whole answer, as long as it was then revealed line by line.
**Decision.** The photo with its scan line stays up until the whole answer has arrived and been validated. The result screen then writes the paper in one line at a time: each row is drawn in from left to right, starting 0.3 s after the one before. Solutions opened from Recent appear at once, and reduced motion shows everything immediately. The partial-reply reader (`partialJson.ts`, `partialSolution`) is removed, since nothing reads half-written replies any more.
**Rejected.** Smoothing the live stream by queueing lines and releasing them at an even pace: the same look, but more code, and the answer line would still wait on the model.
**Consequence.** Nothing is shown from the reply until it is complete and validated, so the screen never shows working that is later rejected. Supersedes: the live drawing in 2026-12-05 "Draw the working as it streams; move 'How to solve' into the explanation" (the method placement stands).

### 2026-12-05 – Write the tips on the paper; write new lines in; fold the note away

**Context.** The user found the "Tip for explaining it" and "Your student's work" cards (white boxes with coloured left edges) generic and out of keeping with the notebook, wanted the working to fill the screen more smoothly, and rarely needed the note field now that the viewfinder frames one problem.
**Decision.** Both notes are written on the paper under the working: a heading in the teacher's red pen, then the note in pencil, like "How to solve" and the check. While the working streams, only the newest line is animated, written in from left to right; the page follows it unless the parent has scrolled up, and the final redraw is skipped when nothing changed so the last line isn't cut short. Explanations fade in where they land. The note field is hidden behind an "Add a note for MathBot" link.
**Rejected.** A sticky-note style for the tip: another stock device; the paper already has a voice for the teacher's notes.
**Consequence.** Card callouts are gone from the solution; the only callout left is the error under the photo. Supersedes: the callout styles of 2026-12-04 "Dress the app as graph paper under a camera" for solution notes.

### 2026-12-05 – Draw the working as it streams; move "How to solve" into the explanation

**Context.** The wait still felt long: an empty page with a spinner and a seconds counter until the whole reply had arrived. The user also wanted "How to solve" to be part of the deeper explanation, written on the paper rather than in its own box.
**Decision.** The waiting screen shows the parent's own photo with a line sweeping over it ("Reading the problem…"), and no seconds counter. As soon as the first line of working is finished, the result screen opens and the paper fills in line by line: `completedPrefix` in `src/lib/partialJson.ts` cuts the half-written reply after the last finished object and closes it, and `partialSolution` reads it leniently, for display only. The finished reply is still validated strictly before it is saved. "How to solve" is now written by the explanation pass and drawn as the first line on the paper.
**Rejected.** A general partial-JSON library: a 40-line scanner that keeps only whole objects covers this one shape and is tested at every cut point. Keeping the elapsed-seconds counter: counting up made the wait feel longer. (The 2026-12-04 rejection of streaming was about one long reply that ended with the answer; the answer pass is short and draws the answer last line, so streaming now shows it as soon as it is written.)
**Consequence.** The paper can redraw several times during a solve. The method costs nothing unless "Explain each step" is tapped. Supersedes: the method placement in 2026-12-05 "Show only the working; explain only on request".

### 2026-12-05 – Show only the working; explain only on request

**Context.** After answer-first solving went live, the user compared it with Claude chat's version of the same problem: just the notebook paper, red cancel marks and margin notes, and the answer boxed on the paper. The app was mostly used to remind a parent how a problem goes, not to teach the child, so the separate answer box, the whys under every line and the automatic second request were more than was wanted.
**Decision.** The result screen is a one-line "How to solve", then the paper: the working with its red margin notes, and the answer boxed on the last line (added as a boxed line if a reply leaves it out). The separate answer box is gone, and the problem card is hidden when it only repeats the first line of working. The method now comes from the answer pass. The explanation pass (whys, check, student-work feedback, tip) runs only when the parent taps "Explain each step". The Settings switch for whys under each step went away; settings saved with it still load.
**Rejected.** Keeping the automatic second request but hiding its text: it would spend money and API time on explanations that are mostly never read.
**Consequence.** Most solves are one request. Feedback on the child's own working now appears only after "Explain each step". Supersedes: 2026-12-04 "Answer first with the fastest model, explain second" (the automatic explanation pass and the answer box; the fast model and two-pass shapes stand).

### 2026-12-04 – Answer first with the fastest model, explain second

**Context.** On a real phone a solve took far longer than snapping a photo into Claude chat. One request did everything (Opus 5.5 at high effort writing the working, a why per line, a method, a check, student feedback and a tip), and nothing showed until all of it was written. The user asked for the fastest model and for the answer first, with the longer explanation generated after.
**Decision.** Two passes. The answer pass sends the photo with `ANSWER_PROMPT` and returns only the working with short margin notes and the answer (`QuickSolutionSchema`), at low effort. The result screen opens on it, with the answer box straight under the problem, and it is saved to Recent. The explanation pass then runs in the background with `EXPLAIN_PROMPT`, the photo and the finished working, at medium effort, and returns the method, one why per line, the check, student feedback and the tip (`ExplanationSchema`). `mergeExplanation` matches whys to lines only when the counts match exactly, because a why under the wrong line would read as plausible. A saved entry carries `explained`; one without explanations says so and offers a button to write them. The default model is Haiku 5.5, and settings saved before this move to it once (key kept), since every earlier install had Opus saved as the old default.
**Rejected.** Streaming one big reply and drawing it as it arrives: the answer would still come last, after every explanation above it. Haiku with thinking turned off: faster again, but the working is the only reasoning it would do before committing to an answer. Fast mode: a paid speed-up that isn't offered for Haiku.
**Consequence.** Accuracy at low effort on Haiku is unmeasured; if real problems come back wrong, raise the model or effort first. Two requests per photo, but the explanation pass reads the working instead of re-solving it. Haiku has no server-side fallback, so a declined photo shows the "couldn't be answered" error. Supersedes: 2026-12-04 "Solve with Claude Opus 5.5, high effort, schema-constrained output and server-side fallback".

### 2026-12-04 – Make the repo public so GitHub Pages is free

**Context.** The account is on GitHub's free plan, which offers Pages only on public repos.
**Decision.** The user made the repo public. Before that, the history was checked: no secrets (the one key-like string is a fake one in a test), the session log on `worklog` holds only timestamps, and the first commit shows the owner's work email.
**Rejected.** A paid plan for private Pages: a cost for no benefit, since the build holds no secrets. Cloudflare Pages or Netlify: another account to manage.
**Consequence.** All code and history are readable by anyone. Never commit anything private, including real worksheet photos (already a rule for fixtures). Supersedes: the private-repo consequence of 2026-12-04 "Host on GitHub Pages, deployed from main by CI".

### 2026-12-04 – Host on GitHub Pages, deployed from main by CI

**Context.** The viewfinder camera and installing on a phone both need HTTPS. The user asked for GitHub Pages.
**Decision.** The CI `test` job packages `dist/` on a push to `main`, and a `deploy` job with `needs: test` publishes that same build with `actions/deploy-pages`. Pages is switched on by hand once (Source: GitHub Actions). `docs/hosting.md` has the steps.
**Rejected.** Building again in the deploy job: what goes live could differ from what passed. Deploying from the `claude/` branch: Pages' environment allows only the default branch, and work branches should not be live.
**Consequence.** The repo is private, so Pages needs a paid GitHub plan; on the free plan the deploy job fails and Cloudflare Pages or Netlify are the fallback. The site is public, which is safe because the build holds no secrets. Supersedes: 2026-12-04 "Don't host it yet".

### 2026-12-04 – Frame the problem in an in-app viewfinder instead of the phone's camera app

**Context.** With the phone's camera app the parent photographed the whole page and then had to type which problem they meant. The user asked for a box in the middle of the camera view that selects one problem, like a QR scanner.
**Decision.** "Snap a problem" opens the camera inside the app (`getUserMedia`, back camera, up to 4K). A centred box, resized symmetrically by dragging a corner, dims everything outside it, and only the framed rectangle is sent. The screen-to-video mapping for the cropped `object-fit: cover` view is a tested pure function in `src/lib/viewfinder.ts`. Where the browser refuses the camera (plain HTTP, permission off, no camera), the screen says why and offers the phone's camera app.
**Rejected.** Cropping after the shot on a still photo: an extra step on every photo. Free-form box placement: a centred box needs one gesture and matches the scanners people already know.
**Consequence.** Over plain HTTP (for example `pnpm dev` opened from a phone over Wi-Fi) only the fallback works; HTTPS hosting brings the viewfinder. Gallery photos are still sent whole. Supersedes: none.

### 2026-12-04 – Dress the app as graph paper under a camera; keep red for the teacher's pen

**Context.** A design pass on the home and settings screens. The first build used a cream background, a red header bar, emoji buttons and a list of identical white cards, a look that could belong to any app.
**Decision.** The app surface is graph-paper blue (`#E6EDF3`) with graphite ink (`#22303D`). Pencil yellow (`#F4C430`) marks the one thing to do next. Red (`#C0392B`) is the teacher's pen: it appears on the notebook pages and on errors, nowhere else. Patrick Hand is for what the teacher writes (app name, the hero, problem names); the system sans is for what the app says. Home opens on a graph-paper "viewfinder" with a shutter button. Recent is a ruled list, not cards. Settings explains each choice in plain words (key status by its last four characters, the model trade-off, a switch for explanations).
**Rejected.** Keeping red as the app's brand colour: it would compete with the red corrections that carry meaning on the solution page. A heavier grid line every fifth square in the hero: it ran through the hint text.
**Consequence.** New screens use the tokens at the top of `src/styles.css`. A new use of red outside the notebook needs a reason. Supersedes: none.

### 2026-12-04 – Write math as a LaTeX subset and draw it with our own renderer

**Context.** Solutions must look handwritten, with cross-cancelling drawn the way a teacher draws it (struck value, new value above a numerator or below a denominator). Structured outputs reject recursive JSON schemas, so a nested math tree can't be the output format.
**Decision.** The model writes each line of working as a string in a small LaTeX subset (listed in `src/lib/prompt.ts`). `src/lib/mathMarkup.ts` parses it without ever throwing, and `src/lib/renderMath.ts` draws it as escaped HTML in Patrick Hand on ruled paper. A test checks that every example in the prompt renders without warnings.
**Rejected.** KaTeX or MathJax: correct, but they draw in typeset fonts and lose the notebook look. A home-made non-LaTeX format: the model writes LaTeX far more reliably.
**Consequence.** Unknown commands show as their name plus a console warning. New notation means adding it to the parser and to the prompt's list together. Supersedes: none.

### 2026-12-04 – Solve with Claude Opus 5.5, high effort, schema-constrained output and server-side fallback

**Context.** Any math problem from a photo: fractions, geometry, algebra, word problems. A wrong step that looks right is the failure that matters most.
**Decision.** `claude-opus-5-5` by default (Sonnet 5.5 selectable in Settings), adaptive thinking at `effort: "high"`, streaming with a 32K output cap, reply constrained to `SolutionSchema` via `output_config.format`, and `fallbacks: "default"` so a safety decline is retried on Anthropic's recommended fallback model. A reply cut off by `max_tokens` is reported as truncated, never shown as a solution.
**Rejected.** Lower effort or a cheaper default model to save cents per photo: the parent's trust in each step is the product. Free-text replies: the UI couldn't lay them out reliably.
**Consequence.** A photo takes roughly 30 seconds to two minutes and costs a few cents to a few tens of cents on the user's key. Supersedes: none.

### 2026-12-04 – Call the Claude API from the browser with the user's own key

**Context.** Personal and family use, and no hosting yet. A backend would exist only to hold a key.
**Decision.** The user pastes their Anthropic API key into Settings. It is stored in that browser's localStorage and sent only to api.anthropic.com, using the SDK's `dangerouslyAllowBrowser` option. No key is ever in source or in the build.
**Rejected.** A small proxy server holding one shared key: it needs hosting, and anyone who found the URL would spend that key.
**Consequence.** Every user needs their own Console account and key. If the app is ever offered to people who shouldn't handle API keys, this needs a backend and a new entry. Supersedes: none.

### 2026-12-04 – Build an installable PWA, not a native Android app

**Context.** The user asked for a personal-use Android app "or maybe simpler a PWA".
**Decision.** One package: Vite, TypeScript, plain DOM (no UI framework), `vite-plugin-pwa` for the manifest and an offline app-shell service worker. Logic in `src/lib/`, DOM wiring in `src/ui/` (layer per folder).
**Rejected.** A native or React Native app: a store listing or sideloading for a five-screen app. A UI framework: five screens and one async call don't need one.
**Consequence.** Installing needs HTTPS hosting (none yet; see the deploy entry). A Trusted Web Activity can wrap the same PWA as an APK later. Supersedes: none.

### 2026-12-04 – Don't host it yet

**Context.** The user chose "none for now" for hosting.
**Decision.** No deploy job. The options are written up in `docs/hosting.md`, whose first line says nothing is set up.
**Rejected.** Picking GitHub Pages by default: a private repo needs a paid plan for it, and the user hasn't chosen.
**Consequence.** The app can't be installed on a phone until a host is chosen. Any deploy job added later declares `needs: test`. Supersedes: none.

### 2026-12-04 – pnpm 10, Node 22, ESM with bundler module resolution

**Context.** The template's "decide first" rows.
**Decision.** One package (no workspaces). pnpm 10.28.0 pinned in `packageManager`. Node 22 in `engines`, `.nvmrc` and CI. ESM with `moduleResolution: "Bundler"`, so imports take no `.js` extension. `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` on.
**Rejected.** `NodeNext` (the template default): this is browser code that Vite bundles, and NodeNext's mandatory `.js` extensions buy nothing here. Workspaces: there is one package.
**Consequence.** If a Node-run package is ever added, it needs its own module setting and a new entry. Supersedes: none.

### 2026-12-04 – TypeScript 6, not 7

**Context.** `pnpm add typescript` installed 7.0, and typescript-eslint 8 refuses to run with it ("typescript-eslint does not support TS 7.0").
**Decision.** Pin `typescript@~6.0`.
**Rejected.** Running TypeScript 7 for `tsc` and 6 for ESLint side by side: two compilers that can disagree.
**Consequence.** Move to 7 when typescript-eslint supports it, in one commit with a superseding entry. Supersedes: none.

### 2026-12-04 – Gate: typecheck, ESLint flat + Prettier, Vitest on source, production build

**Context.** The template's quality rows. The first production build failed on a missing `workbox-window` import that typecheck, lint and tests all passed.
**Decision.** `pnpm run gate` runs `tsc --noEmit`, ESLint (flat config, no type-aware rules, to keep the hook fast), `prettier --check`, Vitest against the TypeScript source, and `vite build`. The pre-commit hook runs the first three; CI runs all five on every push.
**Rejected.** Leaving the build to a future deploy job: build-only failures would surface after merge.
**Consequence.** Tests live in `test/` mirroring `src/`, and only test `src/lib/`. The UI is checked by hand in a browser. Supersedes: none.

### 2026-12-04 – Keep settings and history in localStorage, through one module

**Context.** No server, so the device is the only place data can live.
**Decision.** `src/lib/storage.ts` is the only code that reads or writes localStorage, validates everything it reads with zod, and keeps the newest 20 solutions. A failed history save drops the oldest entries, and if it still fails, the solution is shown anyway with a note.
**Rejected.** IndexedDB: more code for under 1 MB of data.
**Consequence.** History is per device and per browser; clearing site data clears it. Supersedes: none.

### 2026-12-04 – Sentence case for UI copy, camelCase filenames, no .mcp.json

**Context.** Template rows that become conventions by accident if left open.
**Decision.** Headings and buttons in sentence case ("Take a photo", "Solve another"). camelCase `.ts` filenames. No `.mcp.json`: no MCP server is a project dependency.
**Rejected.** Title Case: reads stiffly on a phone.
**Consequence.** New screens match the existing copy. Supersedes: none.

## Open variants

Every row below is something all four audited projects needed and answered differently, or answered
by accident. The rows settled at init (2026-12-04) are recorded above and removed from these
tables. When one of the rows left here comes up, record the answer as a dated entry above and delete
the row. A row left unanswered becomes a convention by default, which is how most of these got their
current answers.

### Repo and code

| Item                         | Options seen                                                                                                                    | Recommended default                                                         | Why                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Shared code: source or build | Raw `.ts`, no build step, consumed directly; cross-tree relative imports; built to `dist` for API but aliased to source for web | Build once to `dist`; if you consume source anywhere, say so in `CLAUDE.md` | The split-consumption project flagged it as a thing you'd get wrong fresh                                     |
| Migrations                   | Numbered hand-written SQL with explicit RLS/grants + tiny runner; none; none; none                                              | Numbered, forward-only, hand-authored, idempotent runner                    | Only one project has an answer, but "easy to wrongly run `drizzle-kit generate`" is a real trap worth pinning |
| Logging                      | pino structured with event names; `console.*`; `console.*`; framework `context.log`                                             | Structured logger with event-name strings                                   | Only one project does it, but it is the only one that can answer "what failed last Tuesday"                   |
| Second code population       | ES5 browser globals alongside modern Node tooling                                                                               | Avoid; if unavoidable, state the constraint and mark duplicated symbols     | Duplicated compute logic in three parallel copies meant the same bug was fixed by hand three times            |
| Version strings              | Four different schemes inside one repo; package `version` only                                                                  | One scheme, stated                                                          | Nobody could tell which build was live                                                                        |

### Quality gates

| Item                  | Options seen                                                                                                                                | Recommended default                                                  | Why                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------- |
| Real deps vs mocks    | Real Postgres with an RLS guard refusing privileged roles; Azurite emulator, self-skipping locally; Azurite booted by the test itself; none | Emulator/real dependency, self-skipping when unconfigured            | Both projects that mocked nothing caught the bugs that mattered |
| Test fixtures         | Sanitized workbooks committed with gitignore exceptions; none                                                                               | Sanitized fixtures committed, format blocked globally                | Otherwise the suite depends on files that exist on one machine  |
| LLM output evaluation | Manual comparison against client deliverables                                                                                               | Golden-answer harness from day one if the product ships model output | Named as missing; accuracy currently rests on one person's eyes |

### Git and delivery

| Item                        | Options seen                                                                                                              | Recommended default                                                      | Why                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Delivery flow               | Long-lived branch, no PRs; direct pushes to main; manual paste; PR merge commits, one commit per PR, no squash            | PRs into trunk, squash, one branch per change                            | The long-lived-branch project needed 15 PRs to merge one branch            |
| PR template / CODEOWNERS    | None in any of the four                                                                                                   | A short PR template: what changed, why, what you ran                     | Three listed it under missing-before-day-one                               |
| Where production data lives | A private `data-deploy` git branch merged at build; gitignored runtime files; n/a; cloud storage                          | Never a git branch                                                       | Works, but couples a data update to a deploy                               |
| Windows launcher            | `start.bat` with `git fetch` + `reset --hard`; `start-backend.bat`; two `.bat` launchers; `start.bat` with `reset --hard` | Keep the launcher, drop the hard reset — refuse to start on a dirty tree | Present in three of four, and the reset silently destroys uncommitted work |

### Ops and product shape

| Item                     | Options seen                                                                                                    | Recommended default                                                            | Why                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Local emulator           | Azurite as a devDependency with a connection-string fallback; Azurite in CI only; Docker Compose Postgres; none | Emulator as a devDependency with a fallback so a clone runs unconfigured       | The only project where a fresh clone just worked                                                    |
| IaC                      | Bicep, authored, never applied, live names differ                                                               | If it exists it is authoritative; if it is not, say so in line one of the file | The doc said "not yet applied" while the workflow was already deploying                             |
| Docs topic folders       | `docs/SPEC.md` as source of truth; 17 root `.md` files; none; `docs/{security,runbooks,pitch}/`                 | `docs/` with topic folders + a doc index in `CLAUDE.md`                        | 17 root markdown files needed an index to be usable                                                 |
| Auth model               | Session + role CHECK + row-level security; JWT + magic links; none; Entra + a per-page gate object              | Project-specific                                                               | Genuinely determined by the product                                                                 |
| Multi-tenancy            | RLS with `SET LOCAL app.tenant_id`; tenant JSON file; none; partition-key-per-tenant                            | Enforce at the data layer, not the query site, when the database supports it   | The RLS project could not leak across tenants even with a bug in a handler                          |
| Dev/seed endpoint gate   | Three-state `DEV_TOOLS` (`on`/`off`/environment-detected), endpoints 404 when off                               | Copy the three-state pattern                                                   | "Do not let a synthetic record touch a real tenant" needed three enforcement points before it stuck |
| Side-effect integrations | SMTP + Teams webhooks behind a `*_LIVE` capture-vs-send flag; Resend; ACS email                                 | Capture-vs-send flag, defaulting to capture                                    | Both projects that send mail invented the same flag independently                                   |
