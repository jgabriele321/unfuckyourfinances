import { db } from "../../data/db";
import { ensureSettings } from "../../data/actions";

export async function getOpenRouterKey(): Promise<string | undefined> {
  const settings = await ensureSettings();
  return settings.openrouter_api_key;
}

export async function saveOpenRouterKey(apiKey: string): Promise<void> {
  const settings = await ensureSettings();
  await db.settings.put({
    ...settings,
    openrouter_api_key: apiKey,
  });
}
