import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

const API_PORT = 8002;
const WEB_PORT = 3100;

// Each run gets its own database schema. Test workers inherit the name through the environment.
process.env.TWIGGY_DB_SCHEMA ??= `twiggy_test_${randomBytes(4).toString("hex")}`;
process.env.E2E_API_URL = `http://localhost:${API_PORT}`;
export const python = process.platform === "win32" ? "..\\.venv\\Scripts\\python" : "../.venv/bin/python";

export default defineConfig({
  testDir: "tests/e2e",
  globalTeardown: "./tests/e2e/teardown.ts",
  fullyParallel: true,
  workers: 5,
  timeout: 90_000,
  expect: { timeout: 25_000 }, // the database is an ocean away
  use: { baseURL: `http://localhost:${WEB_PORT}`, screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  webServer: [
    {
      command: `${python} -m app.seed && ${python} -m uvicorn app.main:app --port ${API_PORT}`,
      cwd: "../backend",
      env: { TWIGGY_CORS_ORIGINS: `["http://localhost:${WEB_PORT}"]`, TWIGGY_SIMULATOR_SPEED: "20" },
      url: `http://localhost:${API_PORT}/health`,
      timeout: 120_000,
    },
    {
      command: `npx vite --port ${WEB_PORT}`,
      env: { VITE_API_URL: `http://localhost:${API_PORT}` },
      url: `http://localhost:${WEB_PORT}`,
    },
  ],
});
