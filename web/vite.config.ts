import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": "http://localhost:9222",
      "/rpc": "http://localhost:9222",
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/setupTests.ts"],
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/gen/**", "src/main.tsx"],
      reporter: ["text", "lcovonly"],
    },
  },
});
