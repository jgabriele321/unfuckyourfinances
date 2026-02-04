import { db } from "../../data/db";
import type {
  AiRequestLogRecord,
  CoachActionRecord,
  ImportRecord,
  MerchantRuleRecord,
  RecurringGroupRecord,
  SettingsRecord,
  TransactionRawRecord,
  TransactionRecord,
} from "../../data/types";

const BACKUP_VERSION = 1;

export interface BackupPayload {
  version: number;
  exported_at: string;
  data: {
    imports: ImportRecord[];
    transactions: TransactionRecord[];
    transactions_raw: TransactionRawRecord[];
    merchant_rules: MerchantRuleRecord[];
    recurring_groups: RecurringGroupRecord[];
    coach_actions: CoachActionRecord[];
    settings: SettingsRecord[];
    ai_request_logs: AiRequestLogRecord[];
  };
}

export async function exportBackup(): Promise<BackupPayload> {
  const [
    imports,
    transactions,
    transactionsRaw,
    merchantRules,
    recurringGroups,
    coachActions,
    settings,
    aiRequestLogs,
  ] = await Promise.all([
    db.imports.toArray(),
    db.transactions.toArray(),
    db.transactions_raw.toArray(),
    db.merchant_rules.toArray(),
    db.recurring_groups.toArray(),
    db.coach_actions.toArray(),
    db.settings.toArray(),
    db.ai_request_logs.toArray(),
  ]);

  return {
    version: BACKUP_VERSION,
    exported_at: new Date().toISOString(),
    data: {
      imports,
      transactions,
      transactions_raw: transactionsRaw,
      merchant_rules: merchantRules,
      recurring_groups: recurringGroups,
      coach_actions: coachActions,
      settings,
      ai_request_logs: aiRequestLogs,
    },
  };
}

export async function importBackup(payload: BackupPayload, mode: "merge" | "replace") {
  if (payload.version !== BACKUP_VERSION) {
    throw new Error(`Unsupported backup version ${payload.version}`);
  }

  const data = payload.data;

  await db.transaction(
    "rw",
    [
      db.imports,
      db.transactions,
      db.transactions_raw,
      db.merchant_rules,
      db.recurring_groups,
      db.coach_actions,
      db.settings,
      db.ai_request_logs,
    ],
    async () => {
      if (mode === "replace") {
        await Promise.all([
          db.imports.clear(),
          db.transactions.clear(),
          db.transactions_raw.clear(),
          db.merchant_rules.clear(),
          db.recurring_groups.clear(),
          db.coach_actions.clear(),
          db.settings.clear(),
          db.ai_request_logs.clear(),
        ]);
      }

      await writeTable(db.imports, data.imports ?? [], mode);
      await writeTable(db.transactions, data.transactions ?? [], mode);
      await writeTable(db.transactions_raw, data.transactions_raw ?? [], mode);
      await writeTable(db.merchant_rules, data.merchant_rules ?? [], mode);
      await writeTable(db.recurring_groups, data.recurring_groups ?? [], mode);
      await writeTable(db.coach_actions, data.coach_actions ?? [], mode);
      await writeTable(db.settings, data.settings ?? [], mode);
      await writeTable(db.ai_request_logs, data.ai_request_logs ?? [], mode);
    }
  );
}

export function downloadBackup(payload: BackupPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ufyf-backup-${payload.exported_at.slice(0, 10)}.ufyf.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function writeTable<T>(
  table: { bulkAdd: (items: T[]) => Promise<unknown>; bulkPut: (items: T[]) => Promise<unknown> },
  items: T[],
  mode: "merge" | "replace"
) {
  if (!items.length) return;
  if (mode === "replace") {
    await table.bulkAdd(items);
    return;
  }
  await table.bulkPut(items);
}
