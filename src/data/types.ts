export const CATEGORIES = [
  "Housing",
  "Utilities",
  "Subscriptions",
  "Groceries",
  "Dining",
  "Coffee",
  "Transportation",
  "Travel",
  "Health",
  "Shopping",
  "Debt",
  "Investing",
  "Taxes",
  "Fees",
  "Gifts",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export type CategorySource = "ai" | "manual" | "rule" | "default" | null;

export type TxType =
  | "purchase"
  | "payment"
  | "transfer"
  | "refund"
  | "cash_withdrawal"
  | "unknown";

export interface ImportRecord {
  id: string;
  file_name: string;
  source_label?: string;
  imported_at: string;
  date_min?: string;
  date_max?: string;
  raw_hash?: string;
  header_signature?: string;
  column_mapping_json?: string;
}

export interface TransactionRawRecord {
  id: string;
  import_id: string;
  raw_json: string;
  raw_date?: string;
  raw_amount?: string;
  raw_description?: string;
  parse_status: "ok" | "error";
}

export interface TransactionRecord {
  id: string;
  import_id: string;
  posted_date: string;
  amount: number;
  merchant_raw: string;
  merchant_norm: string;
  display_merchant: string;
  category: Category | null;
  category_source: CategorySource;
  ai_confidence?: number;
  ai_reason?: string;
  reimbursed_pct: number;
  notes?: string;
  flags: string[];
  tx_type: TxType;
  excluded_from_spend: boolean;
  matched_refund_group_id?: string | null;
  recurring_group_id?: string | null;
}

export interface MerchantRuleRecord {
  id: string;
  merchant_norm_match: string;
  category: Category;
  created_at: string;
}

export interface RecurringGroupRecord {
  id: string;
  merchant_norm: string;
  display_name: string;
  frequency: "weekly" | "monthly" | "yearly" | "other";
  typical_amount: number;
  amount_variability: number;
  occurrences: number;
  last_seen: string;
  next_expected?: string;
  annualized_cost: number;
  confidence_score: number;
  is_subscription: boolean;
  is_utility: boolean;
  is_canceled: boolean;
  canceled_at?: string | null;
  notes?: string;
}

export interface SettingsRecord {
  id: "settings";
  canonical_categories: Category[];
  openrouter_api_key?: string;
  monthly_post_tax_income?: number;
  target_monthly_savings?: number;
  mapping_by_signature?: Record<string, ColumnMapping>;
}

export interface CoachActionRecord {
  id: string;
  created_at: string;
  title: string;
  impact_estimate_monthly: number;
  reason: string;
  steps_json: string;
  status: "open" | "done" | "snoozed";
  snoozed_until?: string | null;
}

export interface AiRequestLogRecord {
  id: string;
  created_at: string;
  task: "categorize" | "coach";
  model: string;
  status: "ok" | "error";
  token_estimate?: number;
  error_message?: string;
}

export interface ColumnMapping {
  date?: string;
  description?: string;
  amount?: string;
  debit?: string;
  credit?: string;
  category?: string;
  type?: string;
}
