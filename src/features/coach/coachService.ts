import { db } from "../../data/db";
import { buildCoachPayload } from "./buildPayload";
import { callOpenRouter } from "../openrouter/client";
import { buildCoachMessages, parseCoachResponse } from "../openrouter/coach";

export async function generateCoachPlan(apiKey: string, model: string) {
  const payload = await buildCoachPayload();
  const messages = buildCoachMessages(payload);
  const logId = crypto.randomUUID();

  try {
    const result = await callOpenRouter({
      apiKey,
      model,
      messages,
      temperature: 0,
    });

    const parsed = parseCoachResponse(result.content);

    await db.ai_request_logs.put({
      id: logId,
      created_at: new Date().toISOString(),
      task: "coach",
      model,
      status: "ok",
    });

    await db.coach_actions.clear();
    await db.coach_actions.bulkAdd(
      parsed.actions.map((action) => ({
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        title: action.title,
        impact_estimate_monthly: action.impact_estimate_monthly,
        reason: action.reason,
        steps_json: JSON.stringify(action.steps),
        status: "open" as const,
        snoozed_until: null,
      }))
    );

    return parsed.actions.length;
  } catch (error) {
    await db.ai_request_logs.put({
      id: logId,
      created_at: new Date().toISOString(),
      task: "coach",
      model,
      status: "error",
      error_message: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
