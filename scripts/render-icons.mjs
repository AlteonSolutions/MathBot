// Renders docs/icons/icon.svg into the PNG sizes the web app manifest needs. Run after editing
// the SVG: `pnpm icons`. Uses the Playwright Chromium that is already on the dev machine or
// container; it is not a project dependency because it is only needed here, rarely.
import { readFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed. Run: npx playwright install chromium, then retry.");
  process.exit(1);
}

const svg = await readFile(new URL("../docs/icons/icon.svg", import.meta.url), "utf8");
// Inlined as a data URL: a page opened with setContent may not load file:// fonts.
const fontBytes = await readFile(
  new URL(
    "../node_modules/@fontsource/patrick-hand/files/patrick-hand-latin-400-normal.woff2",
    import.meta.url,
  ),
);
const font = `data:font/woff2;base64,${fontBytes.toString("base64")}`;
await mkdir(new URL("../public/icons/", import.meta.url), { recursive: true });

// Maskable icons get cropped to a circle by Android, so that variant gets a 10% safe margin.
const outputs = [
  { file: "icon-192.png", size: 192, pad: 0 },
  { file: "icon-512.png", size: 512, pad: 0 },
  { file: "icon-maskable-512.png", size: 512, pad: 0.1 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, pad } of outputs) {
  const inner = Math.round(size * (1 - 2 * pad));
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><head><style>
    @font-face { font-family: "Patrick Hand"; src: url("${font}"); }
    html, body { margin: 0; background: #fdfcf5; }
    div { width: ${size}px; height: ${size}px; display: grid; place-items: center; }
    svg { width: ${inner}px; height: ${inner}px; }
  </style></head><body><div>${svg}</div></body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: new URL(`../public/icons/${file}`, import.meta.url).pathname });
  console.log("wrote", file);
}
await browser.close();
