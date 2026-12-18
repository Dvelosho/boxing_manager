/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { hashDirs, serviceWorkerVersion } from "./build/assetsVersion";

const assetsVersion = hashDirs(path.resolve(__dirname, "public"), [
  "sprites",
  "audio",
  "icons",
  "video",
]);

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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (
              id.includes("/pixi.js/") ||
              id.includes("\\pixi.js\\") ||
              id.includes("/@pixi/") ||
              id.includes("\\@pixi\\")
            ) {
              return "pixi";
            }
            if (
              id.includes("/firebase/") ||
              id.includes("\\firebase\\") ||
              id.includes("/@firebase/") ||
              id.includes("\\@firebase\\")
            ) {
              return "firebase";
            }
            if (
              id.includes("/react-router") ||
              id.includes("\\react-router") ||
              id.includes("/@remix-run/")
            ) {
              return "react-router";
            }
            if (
              id.includes("/react-dom/") ||
              id.includes("\\react-dom\\") ||
              id.includes("/react/") ||
              id.includes("\\react\\") ||
              id.includes("/scheduler/")
            ) {
              return "react-vendor";
            }
            if (id.includes("/zod/") || id.includes("\\zod\\")) {
              return "zod";
            }
          }
          // Workspace / linked sim-core (source or built dist).
          if (
            id.includes("/packages/sim-core/") ||
            id.includes("\\packages\\sim-core\\") ||
            id.includes("@boxing-manager/sim-core")
          ) {
            return "sim-core";
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    globals: true,
    css: true,
  },
});
