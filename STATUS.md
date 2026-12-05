# Status

_Last updated 2026-12-04._

## Works

- In-app camera with a resizable viewfinder box that sends only the framed problem, autofocus
  (a back camera that can focus, continuous focus, tap to focus), falling back to
  the phone's camera app where the browser won't open the camera. Gallery photos are sent whole.
- Photo from camera or gallery, optional note ("just #4"), solve, worked solution in notebook
  style with margin notes, a short "How to solve" method summary, cross-cancelling, a check section, feedback on the student's work when
  the photo shows it, and a tip for explaining it.
- Result screen: each problem headed by its ringed number and topic, ruled lines drawn under every
  line of working so explanations can't push the writing off the lines, and a boxed answer.
- Several problems in one photo are solved separately, in page order, with a cut line between them.
- Unreadable or non-math photos get a message saying what to retake instead of a made-up answer.
- Recent: the last 20 solutions with thumbnails, on the device.
- While solving, the photo is shown with a scan line until the whole answer is in; then the
  working is written onto the paper one line at a time, each drawn in from left to right at a
  steady pace. A solution opened from Recent appears at once.
- A simple result: the working on notebook paper with red margin notes and the answer boxed on
  the last line. Margin notes render any math in them (subscripts, fractions) rather than
  showing raw LaTeX, which they did until 2026-12-05. "Explain each step" fetches a "How to solve" line for the top of the paper, the
  whys, a check, student-work feedback and a tip only when tapped (with a retry if it fails).
- Settings: API key and model (Haiku 5.5 by default, Sonnet 5.5 or Opus 5.5).
- Installable PWA build with offline app shell.
- Gate: 81 unit tests on the parser, renderer, reply handling and storage; an end-to-end check
  against a stubbed API in a phone-sized browser was run by hand on 2026-12-04.

## Not done

- **The fixes from the first real-phone use are not yet re-tried on a phone.** The app is live at
  https://alteonsolutions.github.io/MathBot/ (deployed from `main` by CI). On the first try a
  solve was slow and the camera wouldn't focus. The fast model, the simpler result and the focus changes
  address those, but were checked only against a stubbed API and a simulated camera; real
  phones differ in what focus control they offer a web page.
- **Not tried against the real API with real worksheet photos.** All checks so far used a stubbed
  reply. The first real photos will show whether Haiku 5.5 at low effort gets school problems
  right, how long each pass really takes, and whether the prompts in `src/lib/prompt.ts` need
  tuning. If answers are wrong, raise the model or effort before anything else.
- No diagrams in solutions: geometry is worked in formulas and words only.
