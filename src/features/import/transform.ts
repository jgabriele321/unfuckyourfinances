import type {
  ColumnMapping,
  TransactionRawRecord,
  TransactionRecord,
  TxType,
} from "../../data/types";
import { normalizeMerchant } from "../../utils/normalizeMerchant";

const PAYMENT_KEYWORDS = ["PAYMENT", "AUTOPAY", "ONLINE PAYMENT", "THANK YOU"];
const TRANSFER_KEYWORDS = ["TRANSFER", "ACH", "ZELLE", "TO ", "FROM "];
const CASH_WITHDRAWAL_KEYWORDS = [
  "ATM",
  "CASH WITHDRAWAL",
  "CASH W/D",
  "WITHDRAWAL",
];

function parseNumber(value?: string): number | null {
  if (!value) return null;
  const cleaned = value.replace(/[^0-9.-]/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDateToIso(value?: string): string {
  if (!value) return new Date().toISOString();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

function classifyTxType(description: string, amount: number, typeField?: string): TxType {
  const haystack = `${description} ${typeField ?? ""}`.toUpperCase();
  if (CASH_WITHDRAWAL_KEYWORDS.some((keyword) => haystack.includes(keyword))) {
    return "cash_withdrawal";
  }
  if (PAYMENT_KEYWORDS.some((keyword) => haystack.includes(keyword))) {
    return "payment";
  }
  if (TRANSFER_KEYWORDS.some((keyword) => haystack.includes(keyword))) {
    return "transfer";
  }
  if (amount < 0) {
    return "refund";
  }
  return "purchase";
}

function resolveAmount(row: Record<string, string>, mapping: ColumnMapping): number | null {
  if (mapping.amount) {
    return parseNumber(row[mapping.amount]);
  }
  const debit = mapping.debit ? parseNumber(row[mapping.debit]) : null;
  const credit = mapping.credit ? parseNumber(row[mapping.credit]) : null;
  if (debit !== null) return Math.abs(debit);
  if (credit !== null) return -Math.abs(credit);
  return null;
}

export function mapRowsToTransactions(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
  importId: string
): { transactions: TransactionRecord[]; rawRows: TransactionRawRecord[] } {
  const transactions: TransactionRecord[] = [];
  const rawRows: TransactionRawRecord[] = [];

  rows.forEach((row) => {
    const rawDate = mapping.date ? row[mapping.date] : undefined;
    const rawDescription = mapping.description ? row[mapping.description] : "";
    const amount = resolveAmount(row, mapping);

    if (amount === null) {
      rawRows.push({
        id: crypto.randomUUID(),
        import_id: importId,
        raw_json: JSON.stringify(row),
        raw_date: rawDate,
        raw_amount: "",
        raw_description: rawDescription,
        parse_status: "error",
      });
      return;
    }

    const typeField = mapping.type ? row[mapping.type] : undefined;
    const txType = classifyTxType(rawDescription ?? "", amount, typeField);
    const merchantNorm = normalizeMerchant(rawDescription ?? "");
    const excludedFromSpend =
      txType === "payment" || txType === "transfer" || txType === "refund";

    transactions.push({
      id: crypto.randomUUID(),
      import_id: importId,
      posted_date: parseDateToIso(rawDate),
      amount,
      merchant_raw: rawDescription ?? "",
      merchant_norm: merchantNorm,
      display_merchant: merchantNorm || rawDescription || "Unknown",
      category: null,
      category_source: null,
      reimbursed_pct: 0,
      flags: [],
      tx_type: txType,
      excluded_from_spend: excludedFromSpend,
    });

    rawRows.push({
      id: crypto.randomUUID(),
      import_id: importId,
      raw_json: JSON.stringify(row),
      raw_date: rawDate,
      raw_amount: String(amount),
      raw_description: rawDescription,
      parse_status: "ok",
    });
  });

  return { transactions, rawRows };
}

export function getHeaderSignature(headers: string[]): string {
  return headers.map((header) => header.trim().toLowerCase()).join("|");
}
