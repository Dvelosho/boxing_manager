/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { hashDirs, serviceWorkerVersion } from "./build/assetsVersion";

const assetsVersion = hashDirs(path.resolve(__dirname, "public"), ["sprites", "audio"]);

export default defineConfig({
  plugins: [react(), serviceWorkerVersion(assetsVersion)],
  define: {
    __BM_ASSETS_VERSION__: JSON.stringify(assetsVersion),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5174,
    host: true,
  },
  build: {
    target: "es2020",
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    globals: true,
    css: true,
  },
});
