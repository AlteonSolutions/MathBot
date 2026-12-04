# Hosting

**Not set up yet.** Nothing in this repo deploys the app. This page lists the options so the choice
is quick when it's made.

Android installs a PWA only from an HTTPS address. Once the app is served from one: open it in
Chrome on the phone, tap the ⋮ menu, then **Install app** (or **Add to home screen**).

The build is static files (`pnpm run build` → `dist/`) with relative paths, so it works at a
domain root or under a sub-path. Nothing secret is in it: each person's API key stays on their own
phone. Anyone who finds the URL can use the app, but only with their own key.

## Options

| Option                      | Cost                                                         | Effort                                                          | Notes                                             |
| --------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------- |
| GitHub Pages                | Free for public repos; private repos need a paid GitHub plan | A deploy workflow with `needs: test`                            | Address like `alteonsolutions.github.io/MathBot/` |
| Cloudflare Pages or Netlify | Free tier                                                    | Connect the repo, build command `pnpm run build`, output `dist` | Deploys on every push to `main`                   |
| Azure Static Web Apps       | Free tier                                                    | Create the resource, add its deploy token as a GitHub secret    | Fits if other Alteon apps are on Azure            |

Whichever is chosen: record it in `DECISIONS.md`, add the deploy job to
`.github/workflows/ci.yml` with `needs: test`, and update this page's first line.

## A real Android app later

If a store-installed APK is ever wanted, a Trusted Web Activity (Google's Bubblewrap tool) wraps
the hosted PWA in an Android app with no code changes. It still needs the HTTPS hosting above.
