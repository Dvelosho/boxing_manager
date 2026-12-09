/**
 * Helpers for Vite/React.lazy dynamic import failures (missing chunk after deploy,
 * flaky network). Without recovery, the error unmounts the React tree → black screen.
 */

export const CHUNK_RELOAD_KEY = "bm:chunk-reload";

/** True when a dynamic import / chunk fetch failed. */
export function isChunkLoadError(error: unknown): boolean {
  if (error == null) return false;
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : String(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\d]+ failed|ChunkLoadError/i.test(
    msg,
  );
}

/**
 * Clears the one-shot reload marker after a successful boot so a later chunk
 * failure can reload again.
 */
export function clearChunkReloadFlag(): void {
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_KEY);
  } catch {
    /* private mode */
  }
}

/**
 * Reloads the page once after a chunk load error. Returns true when a reload
 * was triggered (caller should stop throwing / hang the promise).
 */
export function reloadOnceForChunkError(): boolean {
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY) === "1") {
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      return false;
    }
    sessionStorage.setItem(CHUNK_RELOAD_KEY, "1");
  } catch {
    /* If storage is blocked, still attempt a single reload via location. */
  }
  window.location.reload();
  return true;
}

/**
 * Runs a dynamic import factory; on chunk failure, reloads once then rethrows.
 */
export async function importWithChunkRetry<T>(
  factory: () => Promise<T>,
): Promise<T> {
  try {
    const mod = await factory();
    clearChunkReloadFlag();
    return mod;
  } catch (error) {
    if (isChunkLoadError(error) && reloadOnceForChunkError()) {
      // Hang until unload so React does not paint an empty error state mid-reload.
      return new Promise<T>(() => undefined);
    }
    throw error;
  }
}
