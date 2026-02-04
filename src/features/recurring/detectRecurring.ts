import type { RecurringGroupRecord, TransactionRecord } from "../../data/types";

const WEEKLY_RANGE: [number, number] = [6, 8];
const MONTHLY_RANGE: [number, number] = [28, 35];
const YEARLY_RANGE: [number, number] = [330, 400];

const UTILITY_KEYWORDS = [
  "ELECTRIC",
  "GAS",
  "WATER",
  "UTILITY",
  "INTERNET",
  "CABLE",
  "COMCAST",
  "XFINITY",
  "AT&T",
  "VERIZON",
  "SPECTRUM",
];

export function detectRecurringGroups(
  transactions: TransactionRecord[],
  existingGroups: RecurringGroupRecord[] = []
): RecurringGroupRecord[] {
  const existingByMerchant = new Map(
    existingGroups.map((group) => [group.merchant_norm, group])
  );

  const grouped = new Map<string, TransactionRecord[]>();

  for (const tx of transactions) {
    if (!isSpendCandidate(tx)) continue;
    const list = grouped.get(tx.merchant_norm) ?? [];
    list.push(tx);
    grouped.set(tx.merchant_norm, list);
  }

  const results: RecurringGroupRecord[] = [];

  for (const [merchantNorm, items] of grouped.entries()) {
    if (items.length < 2) continue;
    const sorted = items
      .slice()
      .sort((a, b) =>
        new Date(a.posted_date).getTime() - new Date(b.posted_date).getTime()
      );
    const dates = sorted.map((tx) => new Date(tx.posted_date));
    const amounts = sorted.map((tx) => tx.amount);
    const intervals = computeIntervals(dates);

    const cadence = detectCadence(intervals, items.length);
    const stats = computeStats(amounts);
    const lastSeen = dates[dates.length - 1];
    const nextExpected = cadence.days
      ? addDays(lastSeen, cadence.days)
      : null;

    const confidence = computeConfidence({
      cadenceRatio: cadence.ratio,
      occurrences: items.length,
      amountStability: stats.stabilityScore,
      lastSeen,
    });

    const dominantCategory = dominantCategoryFor(items);
    const isUtility =
      dominantCategory === "Utilities" ||
      UTILITY_KEYWORDS.some((keyword) => merchantNorm.includes(keyword));

    const isSubscription =
      cadence.frequency === "monthly" &&
      stats.isStable &&
      !isUtility;

    const annualizedCost = annualizedAmount(stats.median, cadence.frequency);

    const existing = existingByMerchant.get(merchantNorm);
    const displayName = existing?.display_name ?? merchantNorm;

    results.push({
      id: existing?.id ?? crypto.randomUUID(),
      merchant_norm: merchantNorm,
      display_name: displayName,
      frequency: cadence.frequency,
      typical_amount: stats.median,
      amount_variability: stats.variability,
      occurrences: items.length,
      last_seen: lastSeen.toISOString(),
      next_expected: nextExpected ? nextExpected.toISOString() : undefined,
      annualized_cost: annualizedCost,
      confidence_score: confidence,
      is_subscription: existing?.is_subscription ?? isSubscription,
      is_utility: existing?.is_utility ?? isUtility,
      is_canceled: existing?.is_canceled ?? false,
      canceled_at: existing?.canceled_at ?? null,
      notes: existing?.notes ?? "",
    });
  }

  return results.sort((a, b) => b.confidence_score - a.confidence_score);
}

function isSpendCandidate(tx: TransactionRecord): boolean {
  if (tx.amount <= 0) return false;
  if (tx.excluded_from_spend) return false;
  if (tx.tx_type === "payment" || tx.tx_type === "transfer" || tx.tx_type === "refund") {
    return false;
  }
  return true;
}

function computeIntervals(dates: Date[]): number[] {
  const intervals: number[] = [];
  for (let i = 1; i < dates.length; i += 1) {
    const delta =
      (dates[i].getTime() - dates[i - 1].getTime()) / (1000 * 60 * 60 * 24);
    intervals.push(delta);
  }
  return intervals;
}

function detectCadence(intervals: number[], occurrences: number): {
  frequency: "weekly" | "monthly" | "yearly" | "other";
  ratio: number;
  days?: number;
} {
  const weeklyMatches = intervals.filter((value) =>
    inRange(value, WEEKLY_RANGE)
  ).length;
  const monthlyMatches = intervals.filter((value) =>
    inRange(value, MONTHLY_RANGE)
  ).length;
  const yearlyMatches = intervals.filter((value) =>
    inRange(value, YEARLY_RANGE)
  ).length;

  const totalIntervals = Math.max(intervals.length, 1);

  const weeklyRatio = weeklyMatches / totalIntervals;
  const monthlyRatio = monthlyMatches / totalIntervals;
  const yearlyRatio = yearlyMatches / totalIntervals;

  if (weeklyRatio >= monthlyRatio && weeklyRatio >= yearlyRatio && occurrences >= 4) {
    return { frequency: "weekly", ratio: weeklyRatio, days: 7 };
  }

  if (monthlyRatio >= yearlyRatio && occurrences >= 3) {
    return { frequency: "monthly", ratio: monthlyRatio, days: 30 };
  }

  if (yearlyRatio > 0 && occurrences >= 2) {
    return { frequency: "yearly", ratio: yearlyRatio, days: 365 };
  }

  return { frequency: "other", ratio: 0 };
}

function computeStats(values: number[]): {
  mean: number;
  median: number;
  stddev: number;
  variability: number;
  isStable: boolean;
  stabilityScore: number;
} {
  const sorted = values.slice().sort((a, b) => a - b);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const median =
    sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  const stddev = Math.sqrt(variance);
  const variability = mean ? stddev / mean : 0;
  const isStable = stddev < 2 || variability < 0.05;
  const stabilityScore = isStable ? 1 : Math.max(0, 1 - variability * 5);

  return { mean, median, stddev, variability, isStable, stabilityScore };
}

function dominantCategoryFor(items: TransactionRecord[]): string | null {
  const counts = new Map<string, number>();
  for (const tx of items) {
    if (!tx.category) continue;
    counts.set(tx.category, (counts.get(tx.category) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [category, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      best = category;
    }
  }
  return best;
}

function computeConfidence(input: {
  cadenceRatio: number;
  occurrences: number;
  amountStability: number;
  lastSeen: Date;
}): number {
  const cadenceScore = Math.min(input.cadenceRatio, 1) * 50;
  const occurrenceScore = Math.min(input.occurrences / 10, 1) * 20;
  const amountScore = Math.min(Math.max(input.amountStability, 0), 1) * 20;

  const daysSinceLast =
    (Date.now() - input.lastSeen.getTime()) / (1000 * 60 * 60 * 24);
  const recencyScore = daysSinceLast <= 60 ? 10 : daysSinceLast <= 120 ? 5 : 0;

  return Math.round(cadenceScore + occurrenceScore + amountScore + recencyScore);
}

function inRange(value: number, [min, max]: [number, number]): boolean {
  return value >= min && value <= max;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function annualizedAmount(amount: number, frequency: "weekly" | "monthly" | "yearly" | "other"): number {
  switch (frequency) {
    case "weekly":
      return amount * 52;
    case "monthly":
      return amount * 12;
    case "yearly":
      return amount;
    default:
      return 0;
  }
}
