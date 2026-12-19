import "@testing-library/jest-dom/vitest";

// Node 25+ defines its own globalThis.localStorage/sessionStorage (undefined or
// an empty object without --localstorage-file). Vitest's jsdom environment skips
// window keys the Node global already has, so the tests would see Node's storage
// instead of jsdom's. Point both back at the jsdom window's Storage.
const jsdomWindow = (globalThis as { jsdom?: { window: Window } }).jsdom?.window;
for (const key of ["localStorage", "sessionStorage"] as const) {
  const storage = jsdomWindow?.[key];
  if (storage) {
    Object.defineProperty(globalThis, key, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: storage,
    });
  }
}

// jsdom defines media methods that throw "Not implemented" and spam stderr.
HTMLMediaElement.prototype.pause = function pause() {
  /* test stub */
};
HTMLMediaElement.prototype.play = function play() {
  return Promise.resolve();
};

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

// Keep the first-launch intro from covering App-level UI in unrelated tests.
try {
  window.localStorage.setItem("bm.introSeen", "1");
} catch {
  /* ignore */
}

// IndexedDB is unavailable in jsdom — storage tests mock at unit level.
class MemoryIDB {
  store = new Map<string, unknown>();
}
(globalThis as { __bmTestIdb?: MemoryIDB }).__bmTestIdb = new MemoryIDB();
