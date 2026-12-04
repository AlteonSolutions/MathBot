# Hosting

GitHub Pages, deployed by the `deploy` job in `.github/workflows/ci.yml` on every push to
`main` that passes the gate. **Not live yet:** Pages has to be switched on once by hand (below), and
nothing has been merged to `main` yet.

## Turning it on (once)

1. The repo is private, so Pages needs a paid GitHub plan on the `alteonsolutions` account (Team or
   Pro). On the free plan the Pages settings page says so; the other options below then apply.
2. In the repo on github.com: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Merge to `main`. The `deploy` job publishes, and its run page shows the address (normally
   `https://alteonsolutions.github.io/MathBot/`). Settings → Pages shows it too.

The site is public even though the repo is private (private Pages needs GitHub Enterprise). That is
fine here: the build holds no secrets, and the app only works with a key the person types in.

## Installing on Android

Open the address in Chrome on the phone, tap the ⋮ menu, then **Install app** (or **Add to home
screen**). Updates arrive by themselves: the service worker picks up a new deploy the next time the
app is opened.

The build is static files (`pnpm run build` → `dist/`) with relative paths, so it works at a
domain root or under a sub-path like Pages' `/MathBot/`. Nothing secret is in it: each person's API
key stays on their own phone.

## Other options, if Pages is not available

| Option                      | Cost                                                         | Effort                                                          | Notes                                             |
| --------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------- |
| GitHub Pages                | Free for public repos; private repos need a paid GitHub plan | A deploy workflow with `needs: test`                            | Address like `alteonsolutions.github.io/MathBot/` |
| Cloudflare Pages or Netlify | Free tier                                                    | Connect the repo, build command `pnpm run build`, output `dist` | Deploys on every push to `main`                   |
| Azure Static Web Apps       | Free tier                                                    | Create the resource, add its deploy token as a GitHub secret    | Fits if other Alteon apps are on Azure            |

Switching to one of these: record it in `DECISIONS.md`, replace the `deploy` job (keeping
`needs: test`), and update this page's first line.

## A real Android app later

If a store-installed APK is ever wanted, a Trusted Web Activity (Google's Bubblewrap tool) wraps
the hosted PWA in an Android app with no code changes. It still needs the HTTPS hosting above.
