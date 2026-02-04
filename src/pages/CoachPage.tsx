import { useEffect, useMemo, useState } from "react";
import { liveQuery } from "dexie";
import { db } from "../data/db";
import type { CoachActionRecord } from "../data/types";
import { generateCoachPlan } from "../features/coach/coachService";
import { callOpenRouter } from "../features/openrouter/client";
import { DEFAULT_OPENROUTER_MODEL } from "../features/openrouter/constants";
import { getOpenRouterKey, saveOpenRouterKey } from "../features/openrouter/settings";
import { formatCurrency } from "../utils/format";

export default function CoachPage() {
  const [apiKey, setApiKey] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [model, setModel] = useState(DEFAULT_OPENROUTER_MODEL);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [actions, setActions] = useState<CoachActionRecord[]>([]);

  useEffect(() => {
    void getOpenRouterKey().then((stored) => {
      if (stored) setApiKey(stored);
    });
  }, []);

  useEffect(() => {
    let alive = true;
    const subscription = liveQuery(() =>
      db.coach_actions.orderBy("created_at").reverse().toArray()
    ).subscribe({
      next: (data) => {
        if (!alive) return;
        setActions(data);
      },
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  const visibleActions = useMemo(() => {
    const now = Date.now();
    return actions.filter((action) => {
      if (action.status === "snoozed" && action.snoozed_until) {
        return new Date(action.snoozed_until).getTime() <= now;
      }
      return action.status !== "done";
    });
  }, [actions]);

  const handleSave = async () => {
    await saveOpenRouterKey(apiKey.trim());
    setStatus("API key saved locally.");
  };

  const handleGenerate = async () => {
    if (!apiKey.trim()) {
      setStatus("Add your OpenRouter API key first.");
      return;
    }
    setIsGenerating(true);
    setStatus("Generating plan...");
    try {
      const count = await generateCoachPlan(apiKey.trim(), model.trim());
      setStatus(`Generated ${count} actions.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to generate plan");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTest = async () => {
    if (!apiKey.trim()) {
      setStatus("Add your OpenRouter API key first.");
      return;
    }
    setIsTesting(true);
    setStatus("Testing key...");
    try {
      const result = await callOpenRouter({
        apiKey: apiKey.trim(),
        model: model.trim(),
        messages: [
          {
            role: "system",
            content: "Return only the word OK.",
          },
          {
            role: "user",
            content: "ping",
          },
        ],
        temperature: 0,
      });
      if (result.content.includes("OK")) {
        setStatus("Key test OK.");
      } else {
        setStatus("Key responded, but did not return OK.");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Key test failed");
    } finally {
      setIsTesting(false);
    }
  };

  const markDone = async (action: CoachActionRecord) => {
    await db.coach_actions.update(action.id, { status: "done" });
  };

  const snooze = async (action: CoachActionRecord) => {
    const snoozedUntil = new Date();
    snoozedUntil.setDate(snoozedUntil.getDate() + 7);
    await db.coach_actions.update(action.id, {
      status: "snoozed",
      snoozed_until: snoozedUntil.toISOString(),
    });
  };

  return (
    <section className="grid" aria-label="Coach">
      <header className="page-header">
        <div>
          <h1 className="page-title">Coach</h1>
          <p className="page-subtitle">Firm, actionable savings plan.</p>
        </div>
        <button className="card" type="button" onClick={handleGenerate} disabled={isGenerating}>
          {isGenerating ? "Generating..." : "Generate this month's plan"}
        </button>
      </header>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>OpenRouter API Key</div>
        <input
          type="password"
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          placeholder="sk-or-..."
          style={{ width: "100%", maxWidth: 420 }}
        />
        <label style={{ display: "grid", gap: 6, maxWidth: 420, marginTop: 12 }}>
          <span>Model</span>
          <input
            type="text"
            value={model}
            onChange={(event) => setModel(event.target.value)}
          />
        </label>
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <button type="button" onClick={handleSave}>
            Save key locally
          </button>
          <button type="button" onClick={handleTest} disabled={isTesting}>
            {isTesting ? "Testing..." : "Test key"}
          </button>
        </div>
        {status ? <div style={{ marginTop: 8 }}>{status}</div> : null}
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>
          Action list ({visibleActions.length})
        </div>
        {visibleActions.length ? (
          <div className="grid">
            {visibleActions.map((action) => {
              const steps = JSON.parse(action.steps_json) as string[];
              return (
                <div key={action.id} className="card" style={{ border: "1px solid #f0e7da" }}>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{action.title}</div>
                  <div style={{ marginTop: 4, color: "#4a5a67" }}>{action.reason}</div>
                  <div style={{ marginTop: 8, fontWeight: 600 }}>
                    Impact: {formatCurrency(action.impact_estimate_monthly)} / month
                  </div>
                  <ul style={{ marginTop: 8 }}>
                    {steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                  <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                    <button type="button" onClick={() => void markDone(action)}>
                      Mark done
                    </button>
                    <button type="button" onClick={() => void snooze(action)}>
                      Snooze 7 days
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div>No active actions yet. Generate a plan.</div>
        )}
      </div>
    </section>
  );
}
