// Build config. vite-plugin-pwa writes the web app manifest and a service worker that caches the
// app shell, which is what makes the app installable on Android and open offline.
import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // Relative asset paths, so the same build works at a domain root or under a sub-path
  // (GitHub Pages serves a project at /<repo>/).
  base: "./",
  build: {
    // The Anthropic SDK and zod are most of the bundle: ~520 kB minified, ~125 kB gzipped. The
    // service worker caches it after the first visit, so splitting it buys nothing here.
    chunkSizeWarningLimit: 700,
  },
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/*.png"],
      manifest: {
        name: "MathBot",
        short_name: "MathBot",
        description: "Photograph a math problem and get a worked, step-by-step solution.",
        start_url: "./",
        scope: "./",
        display: "standalone",
        orientation: "portrait",
        background_color: "#f1efe7",
        theme_color: "#c0392b",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,woff,woff2}"],
        // API calls go straight to api.anthropic.com and must never be served from cache.
        navigateFallbackDenylist: [/^\/v1\//],
      },
    }),
  ],
  test: {
    include: ["test/**/*.test.ts"],
  },
});
