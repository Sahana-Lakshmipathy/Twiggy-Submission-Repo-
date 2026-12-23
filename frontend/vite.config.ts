import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 3000, strictPort: true }, // the backend allows this origin
  // The first versions with light-dark(). For older ones it would be rewritten to ignore the theme button.
  build: { cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"] },
  test: {
    environment: "jsdom",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    setupFiles: "tests/unit/setup.ts",
    unstubGlobals: true,
  },
});
