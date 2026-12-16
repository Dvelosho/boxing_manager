import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
// maxRetries: concurrent `pnpm -r build` can race (functions/web-app prebuild
// both rebuild sim-core) and hit ENOTEMPTY mid-delete.
rmSync(dist, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
