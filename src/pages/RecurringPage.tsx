import { useEffect, useMemo, useState } from "react";
import { liveQuery } from "dexie";
import { db } from "../data/db";
import type { RecurringGroupRecord, TransactionRecord } from "../data/types";
import { detectRecurringGroups } from "../features/recurring/detectRecurring";
import { formatCurrency } from "../utils/format";

export default function RecurringPage() {
  const [groups, setGroups] = useState<RecurringGroupRecord[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [editingNames, setEditingNames] = useState<Record<string, string>>({});
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [groupTransactions, setGroupTransactions] = useState<TransactionRecord[]>([]);

  useEffect(() => {
    let alive = true;
    const subscription = liveQuery(() => db.recurring_groups.toArray()).subscribe({
      next: (data) => {
        if (!alive) return;
        setGroups(data);
      },
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setGroupTransactions([]);
      return;
    }

    let alive = true;
    void (async () => {
      const group = groups.find((item) => item.id === selectedId);
      if (!group) return;
      const tx = await db.transactions
        .where("merchant_norm")
        .equals(group.merchant_norm)
        .sortBy("posted_date");
      if (!alive) return;
      setGroupTransactions(tx);
    })();

    return () => {
      alive = false;
    };
  }, [selectedId, groups]);

  const runDetection = async () => {
    setStatus("Running detection...");
    const [transactions, existing] = await Promise.all([
      db.transactions.toArray(),
      db.recurring_groups.toArray(),
    ]);
    const detected = detectRecurringGroups(transactions, existing);
    await db.recurring_groups.bulkPut(detected);
    setStatus(`Detected ${detected.length} recurring groups.`);
  };

  const updateGroup = async (id: string, updates: Partial<RecurringGroupRecord>) => {
    await db.recurring_groups.update(id, updates);
  };

  const toggleCanceled = async (group: RecurringGroupRecord) => {
    const isCanceled = !group.is_canceled;
    await updateGroup(group.id, {
      is_canceled: isCanceled,
      canceled_at: isCanceled ? new Date().toISOString() : null,
    });
  };

  const setTag = async (group: RecurringGroupRecord, tag: "subscription" | "utility" | "other") => {
    await updateGroup(group.id, {
      is_subscription: tag === "subscription",
      is_utility: tag === "utility",
    });
  };

  const selectedGroup = useMemo(
    () => groups.find((group) => group.id === selectedId) ?? null,
    [groups, selectedId]
  );

  return (
    <section className="grid" aria-label="Recurring">
      <header className="page-header">
        <div>
          <h1 className="page-title">Recurring & Subscriptions</h1>
          <p className="page-subtitle">Detect patterns and track cancellations.</p>
        </div>
        <button className="card" type="button" onClick={runDetection}>
          Run detection
        </button>
      </header>

      {status ? <div className="card">{status}</div> : null}

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>
          Recurring candidates ({groups.length})
        </div>
        {groups.length ? (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>Merchant</th>
                <th style={{ textAlign: "left" }}>Frequency</th>
                <th style={{ textAlign: "left" }}>Typical</th>
                <th style={{ textAlign: "left" }}>Annualized</th>
                <th style={{ textAlign: "left" }}>Occurrences</th>
                <th style={{ textAlign: "left" }}>Last seen</th>
                <th style={{ textAlign: "left" }}>Next expected</th>
                <th style={{ textAlign: "left" }}>Confidence</th>
                <th style={{ textAlign: "left" }}>Tag</th>
                <th style={{ textAlign: "left" }}>Canceled</th>
                <th style={{ textAlign: "left" }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const displayName =
                  editingNames[group.id] ?? group.display_name;
                const notes = editingNotes[group.id] ?? group.notes ?? "";

                return (
                  <tr key={group.id}>
                    <td>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(event) =>
                          setEditingNames((prev) => ({
                            ...prev,
                            [group.id]: event.target.value,
                          }))
                        }
                        onBlur={() => {
                          if (displayName !== group.display_name) {
                            void updateGroup(group.id, {
                              display_name: displayName,
                            });
                          }
                        }}
                      />
                      <input
                        type="text"
                        value={notes}
                        placeholder="Notes"
                        onChange={(event) =>
                          setEditingNotes((prev) => ({
                            ...prev,
                            [group.id]: event.target.value,
                          }))
                        }
                        onBlur={() => {
                          if (notes !== (group.notes ?? "")) {
                            void updateGroup(group.id, { notes });
                          }
                        }}
                        style={{ marginTop: 6 }}
                      />
                    </td>
                    <td>{group.frequency}</td>
                    <td>{formatCurrency(group.typical_amount)}</td>
                    <td>{formatCurrency(group.annualized_cost)}</td>
                    <td>{group.occurrences}</td>
                    <td>{group.last_seen.slice(0, 10)}</td>
                    <td>{group.next_expected ? group.next_expected.slice(0, 10) : "-"}</td>
                    <td>{group.confidence_score}</td>
                    <td>
                      <select
                        value={
                          group.is_subscription
                            ? "subscription"
                            : group.is_utility
                              ? "utility"
                              : "other"
                        }
                        onChange={(event) =>
                          void setTag(
                            group,
                            event.target.value as "subscription" | "utility" | "other"
                          )
                        }
                      >
                        <option value="subscription">Subscription</option>
                        <option value="utility">Utility</option>
                        <option value="other">Other</option>
                      </select>
                    </td>
                    <td>
                      <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input
                          type="checkbox"
                          checked={group.is_canceled}
                          onChange={() => void toggleCanceled(group)}
                        />
                        {group.is_canceled ? "Canceled" : "Active"}
                      </label>
                    </td>
                    <td>
                      <button type="button" onClick={() => setSelectedId(group.id)}>
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div>No recurring groups yet. Run detection.</div>
        )}
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Group details</div>
        {selectedGroup ? (
          <div className="grid">
            <div>
              <strong>{selectedGroup.display_name}</strong>
              <div>Frequency: {selectedGroup.frequency}</div>
              <div>Typical: {formatCurrency(selectedGroup.typical_amount)}</div>
              <div>Annualized: {formatCurrency(selectedGroup.annualized_cost)}</div>
              <div>Occurrences: {selectedGroup.occurrences}</div>
              <div>Last seen: {selectedGroup.last_seen.slice(0, 10)}</div>
              <div>
                Next expected:{" "}
                {selectedGroup.next_expected ? selectedGroup.next_expected.slice(0, 10) : "-"}
              </div>
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>Recent transactions</div>
              {groupTransactions.length ? (
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: "left" }}>Date</th>
                      <th style={{ textAlign: "left" }}>Amount</th>
                      <th style={{ textAlign: "left" }}>Category</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupTransactions.slice(0, 10).map((tx) => (
                      <tr key={tx.id}>
                        <td>{tx.posted_date.slice(0, 10)}</td>
                        <td>{formatCurrency(tx.amount)}</td>
                        <td>{tx.category ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div>No transactions found.</div>
              )}
            </div>
          </div>
        ) : (
          <div>Select a group to view details.</div>
        )}
      </div>
    </section>
  );
}
