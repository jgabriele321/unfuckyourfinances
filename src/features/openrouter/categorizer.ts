import Ajv from "ajv";
import { CATEGORIES } from "../../data/types";
import type { Category } from "../../data/types";
import type { OpenRouterMessage } from "./client";
import { categorizerResponseSchema } from "./schemas";

export interface CategorizerTransactionInput {
  id: string;
  date: string;
  merchant_raw: string;
  merchant_norm: string;
  amount: number;
}

export interface CategorizerResultItem {
  id: string;
  category: Category;
  confidence: number;
  reason: string;
}

export interface CategorizerResponse {
  results: CategorizerResultItem[];
}

const SYSTEM_MESSAGE = `You are a financial transaction categorization engine.
Return ONLY valid JSON. No markdown. No commentary.
You must choose categories ONLY from the provided list.
If uncertain, use "Other" with low confidence.
Keep reason <= 10 words.`;

export function buildCategorizerMessages(
  transactions: CategorizerTransactionInput[]
): OpenRouterMessage[] {
  return [
    { role: "system", content: SYSTEM_MESSAGE },
    {
      role: "user",
      content: JSON.stringify(
        {
          task: "categorize_transactions",
          rules: {
            categories_allowed: [...CATEGORIES],
            output_constraints: {
              reason_max_words: 10,
              confidence_range: [0, 1],
            },
          },
          hints: {
            cash_withdrawal_hint:
              "If merchant suggests ATM/cash withdrawal, category = Other unless clearly cash withdrawal type.",
            fees_hint:
              "If it's a fee, interest, overdraft, late fee, category = Fees.",
            debt_hint:
              "If it's loan payment, credit card interest, category = Debt (unless fee/interest).",
            subscriptions_hint:
              "If recurring service (streaming, SaaS), category = Subscriptions.",
          },
          transactions,
        },
        null,
        2
      ),
    },
  ];
}

const STRICT_RETRY_MESSAGE = `Your last response was INVALID.
Return ONLY JSON matching the schema exactly:
- Top-level key: results
- Each item must have: id, category, confidence, reason
- No extra keys
- category must be one of the allowed categories
Try again for the same transactions.`;

export function buildStrictRetryMessage(): OpenRouterMessage {
  return { role: "user", content: STRICT_RETRY_MESSAGE };
}

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(categorizerResponseSchema);

export function parseCategorizerResponse(raw: string): CategorizerResponse {
  const parsed = JSON.parse(raw) as CategorizerResponse;
  if (!validate(parsed)) {
    const message = validate.errors?.map((err) => err.message).join(", ");
    throw new Error(`Invalid categorizer response: ${message}`);
  }
  return hardenCategorizerResponse(parsed);
}

export function hardenCategorizerResponse(
  response: CategorizerResponse
): CategorizerResponse {
  const results = response.results.map((item) => {
    let category: Category = item.category;
    let confidence = item.confidence;
    let reason = item.reason;

    if (!CATEGORIES.includes(category)) {
      category = "Other";
      confidence = Math.min(confidence, 0.5);
      reason = "Unclear merchant";
    }

    reason = enforceReasonWordLimit(reason, 10);

    return {
      id: item.id,
      category,
      confidence: clamp(confidence, 0, 1),
      reason,
    };
  });

  return { results };
}

function enforceReasonWordLimit(reason: string, maxWords: number): string {
  const words = reason.trim().split(/\s+/);
  return words.slice(0, maxWords).join(" ");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
