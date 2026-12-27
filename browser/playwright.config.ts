import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:32879";
export default defineConfig({
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL,
    channel: process.platform === "win32" ? "msedge" : "chromium",
    viewport: { width: 1360, height: 930 },
  },
  webServer: {
    command: "pnpm dev",
    cwd: process.cwd(),
    url: baseURL,
    env: { PORT: "32879", AI_PROVIDER: "mock", AI_MODE: "mock" },
  },
});
