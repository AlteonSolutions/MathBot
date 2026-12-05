# MathBot

An installable web app (PWA) for homeschooling parents: photograph any math problem and get a
worked, step-by-step solution in a teacher's notebook style, with a plain reason for every step.

## Facts

- Node 22 is the only Node major here. It appears in `package.json` `engines`, in CI,
  and in `.nvmrc`. Those change in one commit or not at all.
- Package manager: pnpm 10, pinned by `packageManager` in `package.json`. Lockfile is committed; CI installs frozen. Do not install with another manager.
- Layout: one package. `index.html` + `src/main.ts` (entry), `src/ui/` (DOM screens),
  `src/lib/` (pure logic), `test/lib/`, `scripts/`, `public/` (static files), `docs/`.
- Modules: ESM, bundled by Vite (`moduleResolution: Bundler`), so imports take no file extension.
- Shared types and schemas: `src/lib/solution.ts` (the solution shape) and `src/lib/storage.ts` (settings, history). Import them; never redeclare a shape locally.
- `pnpm run setup` on a fresh clone · `pnpm dev` to work · `pnpm run gate` before saying anything is done.

## Working agreement

- Before running anything that changes state (migration, deploy, bulk script, `git` history), say in
  one plain sentence what it will do. Name a concept the first time it comes up; don't assume it.
- Never report a task complete without running `pnpm run gate` and stating the result. "Should pass"
  is not a result.
- A change that departs from a recorded decision gets a new dated entry in `DECISIONS.md` that
  explicitly supersedes the old one. Never silently contradict a recorded decision.
- Update the affected doc in the **same commit** as the code — never "later". If a doc and reality
  disagree, fix the doc in that commit.
- Any doc describing something not yet true (unapplied IaC, a planned integration) says so in its
  first line.

## Code

- Every non-trivial module opens with a block comment: why it exists and what breaks without it.
  If it exists because something failed once, name the failure.
- Put the reason for a number next to the number — limits, timeouts, page sizes, retry counts.
- `src/main.ts` and `src/ui/` hold the entry point and DOM wiring only, and they stay thin. Logic goes in `lib/` as exported named
  functions with no framework import, so tests call them directly without booting a server or a DOM.
- Never create a second copy of logic. Where a copy is genuinely unavoidable (no build step, another
  runtime), prefix every copied symbol with `_` and name the source file in a comment above the block.
- When two similar things are deliberately _not_ unified, say so in a comment at the site, or someone
  will "fix" it.
- All data access goes through `src/lib/storage.ts`. `window.localStorage` is handed to it once, in
  `src/main.ts`; nothing else calls localStorage. Tests pass an in-memory store instead.
- The Claude API is called only from `src/lib/solve.ts`, straight from the browser with the user's own
  key (see `DECISIONS.md`). The prompt that shapes every solution is `src/lib/prompt.ts`.
- Validate at every boundary with zod (`safeParse`, `.strict()` objects) and reject on failure.
  Payloads from our own UI are not trusted.
- Errors carry a code and remediation text. Raw error to the logs, user-safe message to the UI.
  Never hand the client an error payload it will render as if it were data.
- A secondary side effect — email, notification, webhook, avatar fetch, analytics write — may never
  fail the primary action. Catch it, log it, continue.
- Never present a partial result as if it were complete. Return an explicit `truncated`/`partial`
  flag and surface it in the UI.
- No `TODO`/`FIXME`/`HACK` in committed code. Fix it, or record it as a dated entry in `DECISIONS.md`.
- Naming: camelCase filenames, `PascalCase.tsx` for components, camelCase functions, PascalCase
  types, snake_case for DB columns and JSON fields.
- UI copy uses sentence case for headings and buttons. Match the existing screens exactly.

## Environment and secrets

- No secret, signed URL, token, or connection string in source. Ever — not "temporarily", not in a
  `.bat` file, not in a test fixture.
- `.env.example` lists **every** variable the code reads, each with a one-line explanation, whether
  it is required or degrades gracefully, and the command to generate it if it is a secret. Add the
  entry in the same commit as the code that reads the var.
- The app reads no environment variables today. User settings (API key, model) live in the browser
  and are read only through `src/lib/storage.ts`. If an env var is ever added, read it in one config
  module that fails fast with the variable's name. No scattered `process.env` or `import.meta.env` reads.
- A fresh clone must reach a working dev server with `pnpm run setup` and nothing else. Anything that
  can't be automated (a running container, an account, a file) is checked for by that script, which
  prints what to do. Missing optional integrations degrade — they never crash the app.

## Tests and gates

- `pnpm run gate` runs typecheck for **every** package, lint, format check, Vitest, and the production
  build (the PWA plugin only fails at build time).
  If a package's typecheck isn't in the gate, it isn't checked until deploy — put it in the gate.
- Tests exercise the TypeScript source directly. Vitest compiles on the fly, so there is no build
  output that can go stale under a test.
- Test files mirror the source tree under `test/`. Fixtures are sanitized and committed; real
  customer data is not, in any format.
- The failures worth testing are the quiet ones: a wrong number that still renders, a dropped tab
  that still builds. Test the pure function in `lib/`, not the framework around it.
- CI runs the gate on every push. Every deploy job declares `needs: test`.

## Git and delivery

- Commit subject: imperative, sentence case, no conventional-commit prefix, no ticket id. An
  `Area: ` scope prefix is fine. Body is prose: the problem, the decision, the alternative rejected,
  the consequence. The body is not optional on a non-trivial change.
- Trailers on **every** commit, not most: `Co-Authored-By:` (the Claude co-author line the session's attribution gives) and
  `Claude-Session: <url>`.
- Branches are `<kind>/<slug>` off `main`; agent sessions use `claude/<slug>`.
- Never `git reset --hard`, force-push, or `git clean` a tracked tree. Stash, and say that you did.

## Docs

- `README.md` — quick start, layout, architecture · `SETUP.md` — fresh-clone checklist ·
  `DECISIONS.md` — dated, newest first, supersede-don't-contradict · `STATUS.md` — where things
  stand, written to be read cold · `docs/hosting.md` (GitHub Pages deploy and how to switch it on) · `docs/icons/` (icon source).
- The editable source of every generated or shipped asset (PDF, deck, image) lives in `docs/`.
  Generated output alone is a file we will lose.

## Pinned preferences

- (2026-12-04) No em dashes in UI copy or newly written docs and comments; use en dashes.
- (2026-12-05) Ship without asking: once `pnpm run gate` passes and the work is pushed, open a
  pull request to `main` and merge it as soon as its CI checks pass. Merging deploys the app.
