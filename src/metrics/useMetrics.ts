import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { db } from "../data/db";
import type { MetricsResult } from "./computeMetrics";
import { computeMetrics } from "./computeMetrics";

export function useMetrics(): MetricsResult | null {
  const [metrics, setMetrics] = useState<MetricsResult | null>(null);

  useEffect(() => {
    let alive = true;

    const subscription = liveQuery(async () => {
      const [transactions, recurring] = await Promise.all([
        db.transactions.toArray(),
        db.recurring_groups.toArray(),
      ]);
      return computeMetrics(new Date(), transactions, recurring);
    }).subscribe({
      next: (value) => {
        if (!alive) return;
        setMetrics(value);
      },
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  return metrics;
}
