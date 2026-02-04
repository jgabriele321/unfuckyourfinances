import type { TransactionRecord } from "../../data/types";

const REFUND_MATCH_WINDOW_DAYS = 60;
const AMOUNT_TOLERANCE = 0.01;

export function applyRefundMatching(
  transactions: TransactionRecord[]
): TransactionRecord[] {
  const positivesByKey = new Map<string, TransactionRecord[]>();

  for (const tx of transactions) {
    if (tx.amount <= 0) continue;
    const key = matchKey(tx.merchant_norm, tx.amount);
    const list = positivesByKey.get(key) ?? [];
    list.push(tx);
    positivesByKey.set(key, list);
  }

  const updated = transactions.map((tx) => ({ ...tx }));
  const byId = new Map(updated.map((tx) => [tx.id, tx]));

  for (const refund of updated) {
    if (refund.amount >= 0) continue;
    const key = matchKey(refund.merchant_norm, Math.abs(refund.amount));
    const candidates = positivesByKey.get(key);
    if (!candidates?.length) {
      refund.excluded_from_spend = true;
      continue;
    }

    const match = findClosestDateMatch(refund, candidates);
    if (!match) {
      refund.excluded_from_spend = true;
      continue;
    }

    const matchedRefundGroupId = crypto.randomUUID();
    const original = byId.get(match.id);
    if (!original) continue;

    refund.matched_refund_group_id = matchedRefundGroupId;
    refund.excluded_from_spend = true;

    original.matched_refund_group_id = matchedRefundGroupId;
    original.excluded_from_spend = true;
  }

  return updated;
}

function matchKey(merchantNorm: string, amount: number): string {
  return `${merchantNorm}|${amount.toFixed(2)}`;
}

function findClosestDateMatch(
  refund: TransactionRecord,
  candidates: TransactionRecord[]
): TransactionRecord | null {
  const refundTime = new Date(refund.posted_date).getTime();
  let best: TransactionRecord | null = null;
  let bestDelta = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    const candidateTime = new Date(candidate.posted_date).getTime();
    const deltaDays = Math.abs(candidateTime - refundTime) / (1000 * 60 * 60 * 24);
    if (deltaDays > REFUND_MATCH_WINDOW_DAYS) continue;
    const amountDelta = Math.abs(candidate.amount - Math.abs(refund.amount));
    if (amountDelta > AMOUNT_TOLERANCE) continue;
    if (deltaDays < bestDelta) {
      bestDelta = deltaDays;
      best = candidate;
    }
  }

  return best;
}
