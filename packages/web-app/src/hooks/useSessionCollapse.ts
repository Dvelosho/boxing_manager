import { useCallback, useState } from "react";

const PREFIX = "bm-collapse:";

function readSet(key: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

function writeSet(key: string, ids: Set<string>) {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify([...ids]));
  } catch {
    /* private mode / quota — ignore */
  }
}

/**
 * Session-scoped collapse set. Ids in the set are collapsed.
 * Survives in-tab navigation; cleared when the tab session ends.
 */
export function useSessionCollapse(storageKey: string) {
  const [collapsed, setCollapsed] = useState(() => readSet(storageKey));

  const persist = useCallback(
    (next: Set<string>) => {
      setCollapsed(next);
      writeSet(storageKey, next);
    },
    [storageKey],
  );

  const isCollapsed = useCallback(
    (id: string) => collapsed.has(id),
    [collapsed],
  );

  const toggle = useCallback(
    (id: string) => {
      const next = new Set(collapsed);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      persist(next);
    },
    [collapsed, persist],
  );

  const collapseMany = useCallback(
    (ids: readonly string[]) => {
      const next = new Set(collapsed);
      for (const id of ids) next.add(id);
      persist(next);
    },
    [collapsed, persist],
  );

  const expandMany = useCallback(
    (ids: readonly string[]) => {
      const next = new Set(collapsed);
      for (const id of ids) next.delete(id);
      persist(next);
    },
    [collapsed, persist],
  );

  const setAll = useCallback(
    (ids: readonly string[], collapsedAll: boolean) => {
      if (collapsedAll) persist(new Set(ids));
      else {
        const next = new Set(collapsed);
        for (const id of ids) next.delete(id);
        persist(next);
      }
    },
    [collapsed, persist],
  );

  return { isCollapsed, toggle, collapseMany, expandMany, setAll, collapsed };
}
