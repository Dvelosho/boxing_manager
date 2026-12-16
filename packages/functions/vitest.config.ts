import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = dirname(fileURLToPath(import.meta.url));
const simCoreDist = join(root, "../sim-core/dist");

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@boxing-manager\/sim-core$/,
        replacement: join(simCoreDist, "index.js"),
      },
      {
        find: /^@boxing-manager\/sim-core\/(.+)$/,
        replacement: `${simCoreDist}/$1.js`,
      },
    ],
  },
  test: {
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/rules/**"],
  },
});
