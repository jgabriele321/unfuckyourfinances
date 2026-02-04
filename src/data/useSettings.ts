import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { db } from "./db";
import { ensureSettings } from "./actions";
import type { SettingsRecord } from "./types";

export function useSettings(): SettingsRecord | null {
  const [settings, setSettings] = useState<SettingsRecord | null>(null);

  useEffect(() => {
    let alive = true;
    void ensureSettings();

    const subscription = liveQuery(() => db.settings.get("settings")).subscribe({
      next: (data) => {
        if (!alive) return;
        if (data) setSettings(data);
      },
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  return settings;
}
