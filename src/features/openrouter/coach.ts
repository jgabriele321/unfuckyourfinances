import Ajv from "ajv";
import type { OpenRouterMessage } from "./client";
import { coachResponseSchema } from "./schemas";

export interface CoachActionItem {
  title: string;
  impact_estimate_monthly: number;
  reason: string;
  steps: string[];
}

export interface CoachResponse {
  actions: CoachActionItem[];
}

const SYSTEM_MESSAGE = `You are a blunt-but-kind financial coach.
Return ONLY valid JSON. No markdown. No commentary.
Your goal is to help the user save money fast with concrete actions.
Do NOT ask questions. Make reasonable assumptions.
Each action must have:
- title
- impact_estimate_monthly (number, USD)
- reason (<= 18 words)
- steps (3 to 6 bullets)
Prioritize highest impact first.
Tone: firm, direct, supportive. No shame.`;

export function buildCoachMessages(payload: Record<string, unknown>): OpenRouterMessage[] {
  return [
    { role: "system", content: SYSTEM_MESSAGE },
    { role: "user", content: JSON.stringify(payload, null, 2) },
  ];
}

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(coachResponseSchema);

export function parseCoachResponse(raw: string): CoachResponse {
  const parsed = JSON.parse(raw) as CoachResponse;
  if (!validate(parsed)) {
    const message = validate.errors?.map((err) => err.message).join(", ");
    throw new Error(`Invalid coach response: ${message}`);
  }
  return parsed;
}
