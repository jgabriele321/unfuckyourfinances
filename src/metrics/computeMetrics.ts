import type { Category, RecurringGroupRecord, TransactionRecord } from "../data/types";
import { CATEGORIES } from "../data/types";

export interface CategoryRow {
  category: Category;
  thisMonth: number;
  avg12mo: number;
}

export interface MerchantSummary {
  merchant: string;
  spend: number;
  count: number;
}

export interface MetricsResult {
  thisMonthSpend: number;
  lastMonthSpend: number;
  avgMonthlySpend: number;
  subscriptionsTotal: number;
  leakSpend: number;
  categoryTable: CategoryRow[];
  categoryDeltas: Array<{ category: Category; delta: number }>;
  topMerchants: MerchantSummary[];
  leakMerchants: MerchantSummary[];
  dailySpend: Array<{ date: string; spend: number }>;
}

const LEAK_CATEGORIES: Category[] = [
  "Dining",
  "Coffee",
  "Transportation",
  "Shopping",
];

export function computeMetrics(
  now: Date,
  transactions: TransactionRecord[],
  recurringGroups: RecurringGroupRecord[]
): MetricsResult {
  const nowMs = now.getTime();
  const thirtyDaysMs = 1000 * 60 * 60 * 24 * 30;
  const windowStart = nowMs - thirtyDaysMs;
  const lastMonthStart = nowMs - thirtyDaysMs * 2;
  const window365 = nowMs - 1000 * 60 * 60 * 24 * 365;

  const categoryThisMonth = initCategoryMap();
  const categoryLastMonth = initCategoryMap();
  const monthBuckets = new Map<string, Map<Category, number>>();

  let thisMonthSpend = 0;
  let lastMonthSpend = 0;

  const topMerchantMap = new Map<string, MerchantSummary>();
  const leakMerchantMap = new Map<string, MerchantSummary>();
  const dailyMap = new Map<string, number>();

  const recurringByMerchant = new Map(
    recurringGroups.map((group) => [group.merchant_norm, group])
  );

  for (const tx of transactions) {
    const txDate = new Date(tx.posted_date).getTime();
    if (!isSpend(tx)) continue;

    const spend = effectiveSpend(tx);

    if (txDate >= windowStart && txDate <= nowMs) {
      thisMonthSpend += spend;
      if (tx.category) {
        categoryThisMonth.set(tx.category, categoryThisMonth.get(tx.category)! + spend);
      }
      updateMerchant(topMerchantMap, tx.display_merchant, spend);
      if (tx.category && LEAK_CATEGORIES.includes(tx.category)) {
        updateMerchant(leakMerchantMap, tx.display_merchant, spend);
      }
      const dayKey = dateKey(new Date(txDate));
      dailyMap.set(dayKey, (dailyMap.get(dayKey) ?? 0) + spend);
    }

    if (txDate >= lastMonthStart && txDate < windowStart) {
      lastMonthSpend += spend;
      if (tx.category) {
        categoryLastMonth.set(tx.category, categoryLastMonth.get(tx.category)! + spend);
      }
    }

    if (txDate >= window365 && txDate <= nowMs) {
      const key = monthKey(txDate);
      const bucket = monthBuckets.get(key) ?? initCategoryMap();
      if (tx.category) {
        bucket.set(tx.category, bucket.get(tx.category)! + spend);
      }
      monthBuckets.set(key, bucket);
    }
  }

  const monthsCount = Math.max(monthBuckets.size, 1);
  const categoryAvg = initCategoryMap();
  let avgMonthlySpend = 0;

  for (const bucket of monthBuckets.values()) {
    for (const category of CATEGORIES) {
      const amount = bucket.get(category) ?? 0;
      categoryAvg.set(category, categoryAvg.get(category)! + amount);
      avgMonthlySpend += amount;
    }
  }

  for (const category of CATEGORIES) {
    categoryAvg.set(category, categoryAvg.get(category)! / monthsCount);
  }

  avgMonthlySpend = avgMonthlySpend / monthsCount;

  const categoryTable = CATEGORIES.map((category) => ({
    category,
    thisMonth: categoryThisMonth.get(category) ?? 0,
    avg12mo: categoryAvg.get(category) ?? 0,
  }));

  const categoryDeltas = CATEGORIES.map((category) => ({
    category,
    delta:
      (categoryThisMonth.get(category) ?? 0) -
      (categoryLastMonth.get(category) ?? 0),
  }));

  const subscriptionsTotal = sumSubscriptions(
    transactions,
    recurringByMerchant,
    windowStart,
    nowMs
  );

  const leakSpend = LEAK_CATEGORIES.reduce(
    (sum, category) => sum + (categoryThisMonth.get(category) ?? 0),
    0
  );

  return {
    thisMonthSpend,
    lastMonthSpend,
    avgMonthlySpend,
    subscriptionsTotal,
    leakSpend,
    categoryTable,
    categoryDeltas,
    topMerchants: topList(topMerchantMap, 10),
    leakMerchants: topList(leakMerchantMap, 10),
    dailySpend: buildDailySeries(now, dailyMap),
  };
}

function isSpend(tx: TransactionRecord): boolean {
  if (tx.amount <= 0) return false;
  if (tx.excluded_from_spend) return false;
  if (tx.tx_type === "payment" || tx.tx_type === "transfer" || tx.tx_type === "refund") {
    return false;
  }
  return true;
}

function effectiveSpend(tx: TransactionRecord): number {
  return tx.amount * (1 - tx.reimbursed_pct / 100);
}

function initCategoryMap(): Map<Category, number> {
  return new Map(CATEGORIES.map((category) => [category, 0]));
}

function monthKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function updateMerchant(map: Map<string, MerchantSummary>, merchant: string, spend: number): void {
  const key = merchant || "Unknown";
  const entry = map.get(key);
  if (!entry) {
    map.set(key, { merchant: key, spend, count: 1 });
    return;
  }
  entry.spend += spend;
  entry.count += 1;
}

function topList(map: Map<string, MerchantSummary>, max: number): MerchantSummary[] {
  return Array.from(map.values())
    .sort((a, b) => b.spend - a.spend)
    .slice(0, max);
}

function sumSubscriptions(
  transactions: TransactionRecord[],
  recurringByMerchant: Map<string, RecurringGroupRecord>,
  windowStart: number,
  windowEnd: number
): number {
  let total = 0;

  for (const tx of transactions) {
    const txDate = new Date(tx.posted_date).getTime();
    if (txDate < windowStart || txDate > windowEnd) continue;
    if (!isSpend(tx)) continue;
    const group = recurringByMerchant.get(tx.merchant_norm);
    if (!group) continue;
    if (!group.is_subscription) continue;
    const lastSeen = new Date(group.last_seen).getTime();
    if (lastSeen < windowStart) continue;
    total += effectiveSpend(tx);
  }

  return total;
}

function buildDailySeries(now: Date, dailyMap: Map<string, number>) {
  const series: Array<{ date: string; spend: number }> = [];
  for (let offset = 29; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setDate(date.getDate() - offset);
    const key = dateKey(date);
    series.push({ date: key, spend: dailyMap.get(key) ?? 0 });
  }
  return series;
}
