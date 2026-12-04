# Status

_Last updated 2026-12-04._

## Works

- In-app camera with a resizable viewfinder box that sends only the framed problem, falling back to
  the phone's camera app where the browser won't open the camera. Gallery photos are sent whole.
- Photo from camera or gallery, optional note ("just #4"), solve, worked solution in notebook
  style with margin notes, a short "How to solve" method summary, cross-cancelling, a check section, feedback on the student's work when
  the photo shows it, and a tip for explaining it.
- Result screen: each problem headed by its ringed number and topic, ruled lines drawn under every
  line of working so explanations can't push the writing off the lines, and a boxed answer.
- Several problems in one photo are solved separately, in page order, with a cut line between them.
- Unreadable or non-math photos get a message saying what to retake instead of a made-up answer.
- Recent: the last 20 solutions with thumbnails, on the device.
- Settings: API key, model (Opus 5.5 or Sonnet 5.5), explanations on or off.
- Installable PWA build with offline app shell.
- Gate: 48 unit tests on the parser, renderer, reply handling and storage; an end-to-end check
  against a stubbed API in a phone-sized browser was run by hand on 2026-12-04.

## Not done

- **Not live yet.** CI deploys `main` to GitHub Pages, but Pages still has to be switched on in
  the repo settings and the work merged to `main` (steps in `docs/hosting.md`). Until then it
  can't be installed on a phone, and the viewfinder only works on localhost.
- **Not tried against the real API with real worksheet photos.** All checks so far used a stubbed
  reply. The first real photos will show whether the prompt in `src/lib/prompt.ts` needs tuning.
- No diagrams in solutions: geometry is worked in formulas and words only.
