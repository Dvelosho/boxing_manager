import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "..");

describe("PWA smoke", () => {
  it("manifest.json tiene nombre, portrait y theme #d32f2f", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(root, "public/manifest.json"), "utf8"),
    );
    expect(manifest.name).toBe("Mochero Boxing Manager");
    expect(manifest.short_name).toBe("MBM");
    expect(manifest.orientation).toBe("portrait");
    expect(manifest.theme_color).toBe("#d32f2f");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons?.length).toBeGreaterThan(0);
  });

  it("sw.js define cache-first / network-first y offline fallback", () => {
    const sw = readFileSync(resolve(root, "public/sw.js"), "utf8");
    expect(sw).toMatch(/CACHE_STATIC/);
    expect(sw).toMatch(/CACHE_DYNAMIC/);
    expect(sw).toMatch(/offline\.html/);
    expect(sw).toMatch(/cache-first|caches\.match/);
  });

  it("sw.js no precachea index.html (evita shell obsoleto tras deploy)", () => {
    const sw = readFileSync(resolve(root, "public/sw.js"), "utf8");
    const precacheBlock = sw.slice(
      sw.indexOf("const PRECACHE"),
      sw.indexOf("];", sw.indexOf("const PRECACHE")) + 2,
    );
    expect(precacheBlock).toMatch(/offline\.html/);
    expect(precacheBlock).not.toMatch(/["']\/index\.html["']/);
    expect(precacheBlock).not.toMatch(/["']\/["']/);
  });
});
