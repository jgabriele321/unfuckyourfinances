import { db } from "../../data/db";
import type { Category, TransactionRecord } from "../../data/types";
import { CATEGORIES } from "../../data/types";
import { computeMetrics } from "../../metrics/computeMetrics";
import { ensureSettings } from "../../data/actions";

export async function buildCoachPayload() {
  const now = new Date();
  const [transactions, recurringGroups, settings] = await Promise.all([
    db.transactions.toArray(),
    db.recurring_groups.toArray(),
    ensureSettings(),
  ]);

  const metrics = computeMetrics(now, transactions, recurringGroups);

  const thisMonthByCategory = spendByCategory(transactions, now, 0, 30);
  const lastMonthByCategory = spendByCategory(transactions, now, 30, 60);

  const largestMomIncreases = CATEGORIES.map((category) => {
    const thisMonth = thisMonthByCategory.get(category) ?? 0;
    const lastMonth = lastMonthByCategory.get(category) ?? 0;
    return { category, delta: thisMonth - lastMonth };
  })
    .filter((item) => item.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 3);

  const recurringCandidates = recurringGroups
    .slice()
    .sort((a, b) => b.annualized_cost - a.annualized_cost)
    .slice(0, 10)
    .map((group) => ({
      display_name: group.display_name,
      frequency: group.frequency,
      typical_amount: group.typical_amount,
      annualized_cost: group.annualized_cost,
      confidence_score: group.confidence_score,
      is_subscription: group.is_subscription,
      is_canceled: group.is_canceled,
    }));

  const payload = {
    task: "generate_monthly_plan",
    context: {
      time_window_days: 30,
      this_month_spend_total: metrics.thisMonthSpend,
      avg_monthly_spend_12mo: metrics.avgMonthlySpend,
      subscriptions_spend_30d: metrics.subscriptionsTotal,
      fees_spend_30d: thisMonthByCategory.get("Fees") ?? 0,
      leak_spend_30d: metrics.leakSpend,
      largest_mom_increases: largestMomIncreases,
    },
    recurring_candidates_top: recurringCandidates,
    leak_merchants_top: metrics.leakMerchants.map((merchant) => ({
      merchant: merchant.merchant,
      spend: merchant.spend,
      count: merchant.count,
    })),
    category_table: metrics.categoryTable.map((row) => ({
      category: row.category,
      this_month: row.thisMonth,
      avg_12mo: row.avg12mo,
    })),
    constraints: {
      target_monthly_savings: settings.target_monthly_savings ?? 2000,
      no_tax_calculations: true,
    },
  };

  return payload;
}

function spendByCategory(
  transactions: TransactionRecord[],
  now: Date,
  startOffsetDays: number,
  endOffsetDays: number
): Map<Category, number> {
  const end = now.getTime() - startOffsetDays * 24 * 60 * 60 * 1000;
  const start = now.getTime() - endOffsetDays * 24 * 60 * 60 * 1000;
  const map = new Map<Category, number>(
    CATEGORIES.map((category) => [category, 0])
  );

  for (const tx of transactions) {
    const txTime = new Date(tx.posted_date).getTime();
    if (txTime < start || txTime >= end) continue;
    if (!isSpend(tx)) continue;
    if (!tx.category) continue;
    const amount = effectiveSpend(tx);
    map.set(tx.category, (map.get(tx.category) ?? 0) + amount);
  }

  return map;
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
