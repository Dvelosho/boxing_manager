import "@testing-library/jest-dom/vitest";

// Minimal matchMedia for prefers-reduced-motion checks
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

// IndexedDB is unavailable in jsdom — storage tests mock at unit level.
class MemoryIDB {
  store = new Map<string, unknown>();
}
(globalThis as { __bmTestIdb?: MemoryIDB }).__bmTestIdb = new MemoryIDB();
