// Fresh clone to working dev server in one command: `pnpm run setup`.
//
// Checks what it cannot fix (Node major), installs dependencies with the frozen lockfile, turns
// on the repo's git hooks, then says what to do next. The app needs no .env: the only secret is
// the user's Anthropic API key, typed into the app's Settings screen on the device.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const wanted = String(pkg.engines.node);
const have = process.versions.node.split(".")[0];

function run(cmd) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: "inherit" });
}

if (have !== wanted) {
  console.error(
    `Node ${wanted} is required, this is Node ${process.versions.node}.\n` +
      `Install it, for example: nvm install ${wanted} && nvm use ${wanted}`,
  );
  process.exit(1);
}

run("pnpm install --frozen-lockfile");

try {
  run("git config core.hooksPath .githooks");
} catch {
  console.warn("Not a git checkout, so the pre-commit hook was not enabled. Continuing.");
}

console.log(`
Setup done.

  pnpm dev        start the app at http://localhost:5173 (also on your network, for a phone)
  pnpm run gate   typecheck, lint, format check, tests and build

In the app, open Settings and paste an Anthropic API key (create one in the Claude Console at
platform.claude.com). Installing it on Android needs HTTPS hosting: see docs/hosting.md.
`);
