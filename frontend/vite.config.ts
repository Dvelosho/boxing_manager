import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const rootDir = import.meta.dirname;

// Multi-entry islands → Django static/frontend/
export default defineConfig({
  plugins: [react()],
  base: "/static/frontend/",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    origin: "http://127.0.0.1:5173",
    cors: true,
    proxy: {
      "/api": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/accounts": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/boxers": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/media": { target: "http://127.0.0.1:8000", changeOrigin: true },
    },
  },
  build: {
    outDir: path.resolve(rootDir, "../static/frontend"),
    emptyOutDir: true,
    manifest: true,
    rollupOptions: {
      input: {
        dashboard: path.resolve(rootDir, "src/dashboard.tsx"),
        boxerProfile: path.resolve(rootDir, "src/boxerProfile.tsx"),
        preCombatSetup: path.resolve(rootDir, "src/preCombatSetup.tsx"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: (assetInfo) => {
          const name = assetInfo.names?.[0] ?? assetInfo.name ?? "asset";
          if (name.endsWith(".css") || name.includes(".css")) {
            // Prefer stable names for Django templates.
            if (name.includes("dashboard")) return "dashboard.css";
            if (name.includes("precombat") || name.includes("preCombat")) {
              return "preCombatSetup.css";
            }
            if (name.includes("boxer") || name.includes("profile")) {
              return "boxerProfile.css";
            }
            return "[name][extname]";
          }
          return "assets/[name]-[hash][extname]";
        },
      },
    },
  },
});
