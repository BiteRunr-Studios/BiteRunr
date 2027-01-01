import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "*.pw.ts",
  use: { baseURL: "http://127.0.0.1:4287", reducedMotion: "reduce" },
  projects: [
    { name: "compact", use: { viewport: { width: 360, height: 720 } } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: "vp preview --port 4287 --host 127.0.0.1 --strictPort",
    url: "http://127.0.0.1:4287",
  },
});
