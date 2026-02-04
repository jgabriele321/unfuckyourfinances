import { db } from "../../data/db";
import type { TransactionRecord } from "../../data/types";
import { callOpenRouter } from "./client";
import {
  buildCategorizerMessages,
  buildStrictRetryMessage,
  parseCategorizerResponse,
} from "./categorizer";

export interface CategorizeServiceOptions {
  apiKey: string;
  model: string;
}

export async function categorizeTransactionsBatch(
  options: CategorizeServiceOptions,
  transactions: TransactionRecord[]
): Promise<TransactionRecord[]> {
  const payload = transactions.map((tx) => ({
    id: tx.id,
    date: tx.posted_date,
    merchant_raw: tx.merchant_raw,
    merchant_norm: tx.merchant_norm,
    amount: tx.amount,
  }));

  const messages = buildCategorizerMessages(payload);
  const logId = crypto.randomUUID();

  try {
    const result = await callOpenRouter({
      apiKey: options.apiKey,
      model: options.model,
      messages,
      temperature: 0,
    });

    const parsed = parseCategorizerResponse(result.content);
    await db.ai_request_logs.put({
      id: logId,
      created_at: new Date().toISOString(),
      task: "categorize",
      model: options.model,
      status: "ok",
    });

    return applyCategorizerResults(transactions, parsed);
  } catch (error) {
    const firstError = error instanceof Error ? error.message : String(error);
    const retryMessages = [...messages, buildStrictRetryMessage()];

    try {
      const retryResult = await callOpenRouter({
        apiKey: options.apiKey,
        model: options.model,
        messages: retryMessages,
        temperature: 0,
      });
      const parsed = parseCategorizerResponse(retryResult.content);
      await db.ai_request_logs.put({
        id: logId,
        created_at: new Date().toISOString(),
        task: "categorize",
        model: options.model,
        status: "ok",
      });
      return applyCategorizerResults(transactions, parsed);
    } catch (retryError) {
      await db.ai_request_logs.put({
        id: logId,
        created_at: new Date().toISOString(),
        task: "categorize",
        model: options.model,
        status: "error",
        error_message: [
          firstError,
          retryError instanceof Error ? retryError.message : String(retryError),
        ].join(" | "),
      });
      return transactions.map((tx) => ({
        ...tx,
        category: "Other",
        category_source: "ai",
        ai_confidence: 0.3,
        ai_reason: "Fallback",
      }));
    }
  }
}

function applyCategorizerResults(
  transactions: TransactionRecord[],
  parsed: { results: Array<{ id: string; category: string; confidence: number; reason: string }> }
): TransactionRecord[] {
  const resultMap = new Map(
    parsed.results.map((item) => [item.id, item])
  );

  return transactions.map((tx) => {
    const match = resultMap.get(tx.id);
    if (!match) {
      return tx;
    }
    return {
      ...tx,
      category: match.category as TransactionRecord["category"],
      category_source: "ai",
      ai_confidence: match.confidence,
      ai_reason: match.reason,
    };
  });
}
