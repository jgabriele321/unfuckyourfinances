import { db } from "./db";
import { CATEGORIES } from "./types";
import type {
  ColumnMapping,
  ImportRecord,
  SettingsRecord,
  TransactionRecord,
  TransactionRawRecord,
} from "./types";

export function nowIsoDate(): string {
  return new Date().toISOString();
}

export async function ensureSettings(): Promise<SettingsRecord> {
  const existing = await db.settings.get("settings");
  if (existing) {
    return existing;
  }
  const defaults: SettingsRecord = {
    id: "settings",
    canonical_categories: [...CATEGORIES],
    target_monthly_savings: 2000,
    mapping_by_signature: {},
  };
  await db.settings.put(defaults);
  return defaults;
}

export async function saveMapping(
  headerSignature: string,
  mapping: ColumnMapping
): Promise<void> {
  const settings = await ensureSettings();
  const updated: SettingsRecord = {
    ...settings,
    mapping_by_signature: {
      ...(settings.mapping_by_signature ?? {}),
      [headerSignature]: mapping,
    },
  };
  await db.settings.put(updated);
}

export async function getSavedMapping(
  headerSignature: string
): Promise<ColumnMapping | undefined> {
  const settings = await ensureSettings();
  return settings.mapping_by_signature?.[headerSignature];
}

export async function createImportRecord(
  data: Omit<ImportRecord, "id" | "imported_at">
): Promise<ImportRecord> {
  const record: ImportRecord = {
    id: crypto.randomUUID(),
    imported_at: nowIsoDate(),
    ...data,
  };
  await db.imports.put(record);
  return record;
}

export async function addTransactions(
  transactions: TransactionRecord[],
  rawRows?: TransactionRawRecord[]
): Promise<void> {
  await db.transaction("rw", db.transactions, db.transactions_raw, async () => {
    await db.transactions.bulkAdd(transactions);
    if (rawRows?.length) {
      await db.transactions_raw.bulkAdd(rawRows);
    }
  });
}
