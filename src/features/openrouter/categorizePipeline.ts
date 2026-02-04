import type { MerchantRuleRecord, TransactionRecord } from "../../data/types";
import { chunkArray } from "../../utils/chunk";
import {
  DEFAULT_AMOUNT_BUCKET,
  DEFAULT_BATCH_SIZE,
} from "./constants";
import { categorizeTransactionsBatch } from "./categorizeService";

export interface CategorizePipelineOptions {
  apiKey: string;
  model: string;
  batchSize?: number;
  amountBucket?: number;
  onProgress?: (info: { processed: number; total: number; batchSize: number }) => void;
}

interface CacheValue {
  category: TransactionRecord["category"];
  confidence: number;
  reason: string;
}

export function applyMerchantRules(
  transactions: TransactionRecord[],
  merchantRules: MerchantRuleRecord[]
): TransactionRecord[] {
  const ruleMap = new Map(
    merchantRules.map((rule) => [rule.merchant_norm_match, rule.category])
  );

  return transactions.map<TransactionRecord>((tx) => {
    if (tx.category) return tx;
    const ruleCategory = ruleMap.get(tx.merchant_norm);
    if (!ruleCategory) return tx;
    return {
      ...tx,
      category: ruleCategory,
      category_source: "rule" as const,
      ai_confidence: undefined,
      ai_reason: undefined,
    };
  });
}

export async function categorizeWithRulesAndCache(
  options: CategorizePipelineOptions,
  transactions: TransactionRecord[],
  merchantRules: MerchantRuleRecord[]
): Promise<TransactionRecord[]> {
  const updated = applyMerchantRules(transactions, merchantRules);

  const toCategorize = updated.filter((tx) => tx.category === null);
  if (!toCategorize.length) {
    return updated;
  }

  const cache = new Map<string, CacheValue>();
  const pendingByKey = new Map<string, TransactionRecord[]>();

  for (const tx of toCategorize) {
    const key = cacheKey(tx, options.amountBucket ?? DEFAULT_AMOUNT_BUCKET);
    const cached = cache.get(key);
    if (cached) {
      continue;
    }
    const group = pendingByKey.get(key) ?? [];
    group.push(tx);
    pendingByKey.set(key, group);
  }

  const uniquePending = Array.from(pendingByKey.values()).map(
    (group) => group[0]
  );

  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const chunks = chunkArray(uniquePending, batchSize);
  const total = uniquePending.length;
  let processed = 0;

  const indexById = new Map(updated.map((tx, index) => [tx.id, index]));

  for (const chunk of chunks) {
    const resultChunk = await categorizeTransactionsBatch(options, chunk);
    for (const result of resultChunk) {
      const key = cacheKey(result, options.amountBucket ?? DEFAULT_AMOUNT_BUCKET);
      const value: CacheValue = {
        category: result.category ?? "Other",
        confidence: result.ai_confidence ?? 0.3,
        reason: result.ai_reason ?? "Fallback",
      };
      cache.set(key, value);
      const group = pendingByKey.get(key) ?? [result];
      for (const tx of group) {
        const index = indexById.get(tx.id);
        if (index === undefined) continue;
        updated[index] = {
          ...tx,
          category: value.category,
          category_source: "ai" as const,
          ai_confidence: value.confidence,
          ai_reason: value.reason,
        };
      }
    }
    processed += chunk.length;
    options.onProgress?.({ processed, total, batchSize });
  }

  return updated;
}

function cacheKey(tx: TransactionRecord, amountBucket: number): string {
  const bucket = Math.round(tx.amount / amountBucket) * amountBucket;
  return `${tx.merchant_norm}|${bucket}`;
}
