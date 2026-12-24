import { defineConfig } from "@playwright/test";
const port = process.env.TEST_PORT || "5183";
const net = process.env.NET_TEST === "1";
export default defineConfig({
  workers: 1,
  timeout: 60000,
  testMatch: net ? "**/online.spec.ts" : "**/{local,major,library}.spec.ts",
  use: {
    actionTimeout: 7000,
    launchOptions: { executablePath: process.env.CHROMIUM_BIN },
    baseURL: "http://127.0.0.1:" + port + "",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url: "http://127.0.0.1:" + port + "",
    env: {
      VITE_PROJECT_ID: net ? "demo-companion" : "",
      VITE_DATABASE_URL: "https://demo-companion.firebaseio.com",
      VITE_API_KEY: "fake-key",
      VITE_APP_ID: "demo-app",
      VITE_AUTH_DOMAIN: "demo-companion.firebaseapp.com",
      VITE_EMULATORS: "true",
    },
  },
});
