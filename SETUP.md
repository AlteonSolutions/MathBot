# Fresh-clone checklist

1. **Node 22.** `node -v` must print `v22.x`. The same number is in `package.json` `engines`,
   `.nvmrc` and `.github/workflows/ci.yml`; change all three together or none.
2. **pnpm 10.** `corepack enable` gives you the version pinned in `package.json` `packageManager`.
   Don't install with npm or yarn: the lockfile is `pnpm-lock.yaml`.
3. **`pnpm run setup`.** Installs with the frozen lockfile and turns on the pre-commit hook
   (`git config core.hooksPath .githooks`).
4. **`pnpm dev`**, then open http://localhost:5173. No `.env` is needed; see `.env.example`.
5. **An Anthropic API key**, pasted into the app's Settings screen, to actually solve a photo.
   Without one the app runs and says where to add it.
6. **`pnpm run gate`** passes before you change anything, so a failure later is yours.

Optional:

- Testing on a phone: `pnpm dev` listens on your network; open the "Network" URL it prints on a
  phone on the same Wi-Fi. The camera button works, but installing needs HTTPS (`docs/hosting.md`).
- Regenerating icons: `pnpm icons` needs Playwright's Chromium (`npx playwright install chromium`).
