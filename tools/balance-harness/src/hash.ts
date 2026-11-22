import { createHash } from "node:crypto";

/** Stable SHA-256 of a JSON-serializable value (sorted keys). */
export function stableHash(value: unknown): string {
  const json = JSON.stringify(value, (_key, v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        sorted[k] = (v as Record<string, unknown>)[k];
      }
      return sorted;
    }
    return v;
  });
  return createHash("sha256").update(json).digest("hex");
}
