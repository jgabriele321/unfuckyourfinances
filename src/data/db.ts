import Dexie, { type Table } from "dexie";
import type {
  AiRequestLogRecord,
  CoachActionRecord,
  ImportRecord,
  MerchantRuleRecord,
  RecurringGroupRecord,
  SettingsRecord,
  TransactionRawRecord,
  TransactionRecord,
} from "./types";

export class UFYFDatabase extends Dexie {
  imports!: Table<ImportRecord, string>;
  transactions_raw!: Table<TransactionRawRecord, string>;
  transactions!: Table<TransactionRecord, string>;
  merchant_rules!: Table<MerchantRuleRecord, string>;
  recurring_groups!: Table<RecurringGroupRecord, string>;
  coach_actions!: Table<CoachActionRecord, string>;
  settings!: Table<SettingsRecord, string>;
  ai_request_logs!: Table<AiRequestLogRecord, string>;

  constructor() {
    super("ufyf");

    this.version(1).stores({
      imports: "id, imported_at, header_signature",
      transactions_raw: "id, import_id, parse_status",
      transactions:
        "id, import_id, posted_date, merchant_norm, category, tx_type, excluded_from_spend",
      merchant_rules: "id, merchant_norm_match, created_at",
      recurring_groups: "id, merchant_norm, last_seen, confidence_score, is_subscription, is_canceled",
      coach_actions: "id, created_at, status, snoozed_until",
      settings: "id",
      ai_request_logs: "id, created_at, task, status",
    });
  }
}

export const db = new UFYFDatabase();
