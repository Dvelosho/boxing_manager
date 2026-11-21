import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const rootDir = import.meta.dirname;

// Builds a dashboard island into Django's static/frontend/ for production.
// Dev: `npm run dev` + load the Vite client from the Django dashboard template.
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
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/accounts": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/media": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: path.resolve(rootDir, "../static/frontend"),
    emptyOutDir: true,
    manifest: true,
    rollupOptions: {
      input: path.resolve(rootDir, "src/dashboard.tsx"),
      output: {
        entryFileNames: "dashboard.js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: (assetInfo) => {
          if (assetInfo.name && assetInfo.name.endsWith(".css")) {
            return "dashboard.css";
          }
          return "assets/[name]-[hash][extname]";
        },
      },
    },
  },
});
