import { useCallback, useEffect, useState } from "react";
import {
  exportBackup,
  getSettings,
  importBackup,
  listFighters,
  saveSettings,
  type BackupPayload,
  type StoredFighter,
  type StoredSettings,
} from "../utils/storage";

export function useStorage() {
  const [fighters, setFighters] = useState<StoredFighter[]>([]);
  const [settings, setSettings] = useState<StoredSettings | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [f, s] = await Promise.all([listFighters(), getSettings()]);
      setFighters(f);
      setSettings(s);
      setReady(true);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de almacenamiento");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const updateSettings = useCallback(
    async (patch: Partial<Omit<StoredSettings, "id">>) => {
      const next = await saveSettings(patch);
      setSettings(next);
      return next;
    },
    [],
  );

  const backup = useCallback(async () => exportBackup(), []);

  const restore = useCallback(
    async (payload: BackupPayload) => {
      await importBackup(payload);
      await refresh();
    },
    [refresh],
  );

  return {
    ready,
    error,
    fighters,
    settings,
    refresh,
    updateSettings,
    backup,
    restore,
  };
}
