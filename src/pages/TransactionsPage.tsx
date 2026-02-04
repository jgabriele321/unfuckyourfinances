import { useEffect, useMemo, useState } from "react";
import { liveQuery } from "dexie";
import AutoSizer from "react-virtualized-auto-sizer";
import { FixedSizeList, type ListChildComponentProps } from "react-window";
import { db } from "../data/db";
import { CATEGORIES } from "../data/types";
import type { Category, TransactionRecord } from "../data/types";
import { formatCurrency } from "../utils/format";
import { addDays, toDateInputValue } from "../utils/date";

const REIMBURSED_OPTIONS = [0, 25, 50, 75, 100];
const FLAG_OPTIONS = ["Leak", "Review"] as const;
const TX_TYPE_OPTIONS = [
  "purchase",
  "payment",
  "transfer",
  "refund",
  "cash_withdrawal",
  "unknown",
] as const;
const ROW_HEIGHT = 84;

type Flag = (typeof FLAG_OPTIONS)[number];

interface RowData {
  items: TransactionRecord[];
  selectedIds: Set<string>;
  toggleSelected: (id: string) => void;
  merchantEdits: Record<string, string>;
  notesEdits: Record<string, string>;
  setMerchantEdits: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setNotesEdits: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  updateMerchant: (id: string, value: string) => Promise<void>;
  updateCategory: (id: string, value: Category | null) => Promise<void>;
  updateReimbursed: (id: string, value: number) => Promise<void>;
  updateNotes: (id: string, value: string) => Promise<void>;
  updateFlags: (id: string, value: string[]) => Promise<void>;
  updateTxType: (id: string, value: TransactionRecord["tx_type"]) => Promise<void>;
  applyMerchantRule: (tx: TransactionRecord) => Promise<void>;
}

export default function TransactionsPage() {
  const [rows, setRows] = useState<TransactionRecord[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [onlyUncategorized, setOnlyUncategorized] = useState(false);
  const [onlyLeak, setOnlyLeak] = useState(false);
  const [onlyReview, setOnlyReview] = useState(false);
  const [onlyRefundMatches, setOnlyRefundMatches] = useState(false);
  const [txTypeFilter, setTxTypeFilter] = useState("all");
  const [fromDate, setFromDate] = useState(
    toDateInputValue(addDays(new Date(), -30))
  );
  const [toDate, setToDate] = useState(toDateInputValue(new Date()));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkReimbursed, setBulkReimbursed] = useState("");
  const [bulkFlag, setBulkFlag] = useState("");
  const [merchantEdits, setMerchantEdits] = useState<Record<string, string>>({});
  const [notesEdits, setNotesEdits] = useState<Record<string, string>>({});

  useEffect(() => {
    let alive = true;
    const subscription = liveQuery(async () => {
      return db.transactions.toArray();
    }).subscribe({
      next: (data) => {
        if (!alive) return;
        setRows(data);
      },
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  const filtered = useMemo(() => {
    const min = minAmount ? Number(minAmount) : null;
    const max = maxAmount ? Number(maxAmount) : null;
    const fromTime = fromDate ? new Date(fromDate).getTime() : null;
    const toTime = toDate ? addDays(new Date(toDate), 1).getTime() : null;

    return rows.filter((tx) => {
      const flags = tx.flags ?? [];
      if (onlyUncategorized && tx.category) return false;
      if (onlyLeak && !flags.includes("Leak")) return false;
      if (onlyReview && !flags.includes("Review")) return false;
      if (onlyRefundMatches && !tx.matched_refund_group_id) return false;
      if (txTypeFilter !== "all" && tx.tx_type !== txTypeFilter) return false;
      if (category !== "all" && category !== "" && tx.category !== category) {
        return false;
      }
      if (min !== null && tx.amount < min) return false;
      if (max !== null && tx.amount > max) return false;
      const txTime = new Date(tx.posted_date).getTime();
      if (fromTime !== null && txTime < fromTime) return false;
      if (toTime !== null && txTime > toTime) return false;
      if (search.trim()) {
        const needle = search.trim().toLowerCase();
        const haystack = `${tx.display_merchant} ${tx.merchant_raw} ${tx.merchant_norm}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [
    rows,
    search,
    category,
    minAmount,
    maxAmount,
    onlyUncategorized,
    onlyLeak,
    onlyReview,
    onlyRefundMatches,
    txTypeFilter,
    fromDate,
    toDate,
  ]);

  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(filtered.map((tx) => tx.id)));
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const updateCategory = async (id: string, newCategory: Category | null) => {
    await db.transactions.update(id, {
      category: newCategory,
      category_source: newCategory ? "manual" : null,
    });
  };

  const updateReimbursed = async (id: string, value: number) => {
    await db.transactions.update(id, { reimbursed_pct: value });
  };

  const updateMerchant = async (id: string, value: string) => {
    await db.transactions.update(id, { display_merchant: value });
  };

  const updateNotes = async (id: string, value: string) => {
    await db.transactions.update(id, { notes: value });
  };

  const updateFlags = async (id: string, value: string[]) => {
    await db.transactions.update(id, { flags: value });
  };

  const updateTxType = async (
    id: string,
    value: TransactionRecord["tx_type"]
  ) => {
    const excluded =
      value === "payment" || value === "transfer" || value === "refund";
    await db.transactions.update(id, {
      tx_type: value,
      excluded_from_spend: excluded,
    });
  };

  const applyBulkActions = async () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    const updates = await db.transactions.bulkGet(ids);
    const updated = updates
      .filter((tx): tx is TransactionRecord => Boolean(tx))
      .map((tx) => {
        const nextFlags = bulkFlag
          ? bulkFlag === "clear"
            ? []
            : Array.from(new Set([...(tx.flags ?? []), bulkFlag]))
          : tx.flags ?? [];

        return {
          ...tx,
          category:
            bulkCategory && bulkCategory !== ""
              ? (bulkCategory as Category)
              : tx.category,
          category_source:
            bulkCategory && bulkCategory !== "" ? "manual" : tx.category_source,
          reimbursed_pct:
            bulkReimbursed && bulkReimbursed !== ""
              ? Number(bulkReimbursed)
              : tx.reimbursed_pct,
          flags: nextFlags,
        };
      });

    await db.transactions.bulkPut(updated);
    setSelectedIds(new Set());
  };

  const applyMerchantRule = async (tx: TransactionRecord) => {
    if (!tx.category) return;
    const existing = await db.merchant_rules
      .where("merchant_norm_match")
      .equals(tx.merchant_norm)
      .first();
    if (existing) {
      await db.merchant_rules.update(existing.id, { category: tx.category });
    } else {
      await db.merchant_rules.add({
        id: crypto.randomUUID(),
        merchant_norm_match: tx.merchant_norm,
        category: tx.category,
        created_at: new Date().toISOString(),
      });
    }
  };

  const rowData = useMemo<RowData>(
    () => ({
      items: filtered,
      selectedIds,
      toggleSelected,
      merchantEdits,
      notesEdits,
      setMerchantEdits,
      setNotesEdits,
      updateMerchant,
      updateCategory,
      updateReimbursed,
      updateNotes,
      updateFlags,
      updateTxType,
      applyMerchantRule,
    }),
    [filtered, selectedIds, merchantEdits, notesEdits]
  );

  const refundGroups = useMemo(() => {
    const groups = new Map<string, TransactionRecord[]>();
    for (const tx of rows) {
      if (!tx.matched_refund_group_id) continue;
      const list = groups.get(tx.matched_refund_group_id) ?? [];
      list.push(tx);
      groups.set(tx.matched_refund_group_id, list);
    }
    return Array.from(groups.entries()).map(([id, items]) => ({
      id,
      items: items.sort(
        (a, b) =>
          new Date(b.posted_date).getTime() - new Date(a.posted_date).getTime()
      ),
    }));
  }, [rows]);

  return (
    <section className="grid" aria-label="Transactions">
      <header className="page-header">
        <div>
          <h1 className="page-title">Transactions</h1>
          <p className="page-subtitle">Review, edit, and bulk-update spend.</p>
        </div>
        <div className="card">Total transactions: {rows.length}</div>
      </header>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Filters</div>
        <div className="grid grid-3">
          <label style={{ display: "grid", gap: 6 }}>
            <span>Merchant search</span>
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Category</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">All categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Tx type</span>
            <select
              value={txTypeFilter}
              onChange={(event) => setTxTypeFilter(event.target.value)}
            >
              <option value="all">All types</option>
              {TX_TYPE_OPTIONS.map((type) => (
                <option key={type} value={type}>
                  {type.replace("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Date from</span>
            <input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Date to</span>
            <input
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Amount min</span>
            <input
              type="number"
              value={minAmount}
              onChange={(event) => setMinAmount(event.target.value)}
            />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Amount max</span>
            <input
              type="number"
              value={maxAmount}
              onChange={(event) => setMaxAmount(event.target.value)}
            />
          </label>
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
          <label style={{ display: "flex", gap: 8 }}>
            <input
              type="checkbox"
              checked={onlyUncategorized}
              onChange={(event) => setOnlyUncategorized(event.target.checked)}
            />
            Only uncategorized
          </label>
          <label style={{ display: "flex", gap: 8 }}>
            <input
              type="checkbox"
              checked={onlyLeak}
              onChange={(event) => setOnlyLeak(event.target.checked)}
            />
            Flagged leak
          </label>
          <label style={{ display: "flex", gap: 8 }}>
            <input
              type="checkbox"
              checked={onlyReview}
              onChange={(event) => setOnlyReview(event.target.checked)}
            />
            Needs review
          </label>
          <label style={{ display: "flex", gap: 8 }}>
            <input
              type="checkbox"
              checked={onlyRefundMatches}
              onChange={(event) => setOnlyRefundMatches(event.target.checked)}
            />
            Refund matches
          </label>
        </div>
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Bulk actions</div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Set category</span>
            <select
              value={bulkCategory}
              onChange={(event) => setBulkCategory(event.target.value)}
            >
              <option value="">No change</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Set reimbursed %</span>
            <select
              value={bulkReimbursed}
              onChange={(event) => setBulkReimbursed(event.target.value)}
            >
              <option value="">No change</option>
              {REIMBURSED_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}%
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Add flag</span>
            <select
              value={bulkFlag}
              onChange={(event) => setBulkFlag(event.target.value)}
            >
              <option value="">No change</option>
              <option value="Leak">Leak</option>
              <option value="Review">Review</option>
              <option value="clear">Clear flags</option>
            </select>
          </label>
          <button type="button" onClick={applyBulkActions}>
            Apply to {selectedIds.size} selected
          </button>
        </div>
      </div>

      <div className="card tx-table">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>
          Showing {filtered.length} of {rows.length}
        </div>
        <div className="tx-grid tx-header">
          <div>
            <input
              type="checkbox"
              checked={selectedIds.size === filtered.length && filtered.length > 0}
              onChange={toggleSelectAll}
            />
          </div>
          <div>Date</div>
          <div>Merchant</div>
          <div>Amount</div>
          <div>Type</div>
          <div>Category</div>
          <div>Reimbursed %</div>
          <div>Flags</div>
          <div>Notes</div>
          <div>Actions</div>
        </div>
        <div className="tx-list">
          {filtered.length ? (
            <AutoSizer>
              {({ height, width }) => (
                <FixedSizeList
                  height={height}
                  width={width}
                  itemCount={filtered.length}
                  itemSize={ROW_HEIGHT}
                  itemData={rowData}
                >
                  {Row}
                </FixedSizeList>
              )}
            </AutoSizer>
          ) : (
            <div>No transactions yet.</div>
          )}
        </div>
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>
          Refund matches ({refundGroups.length})
        </div>
        {refundGroups.length ? (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>Group</th>
                <th style={{ textAlign: "left" }}>Date</th>
                <th style={{ textAlign: "left" }}>Merchant</th>
                <th style={{ textAlign: "left" }}>Amount</th>
                <th style={{ textAlign: "left" }}>Type</th>
              </tr>
            </thead>
            <tbody>
              {refundGroups.slice(0, 20).flatMap((group) =>
                group.items.map((tx) => (
                  <tr key={`${group.id}-${tx.id}`}>
                    <td>{group.id.slice(0, 8)}</td>
                    <td>{tx.posted_date.slice(0, 10)}</td>
                    <td>{tx.display_merchant}</td>
                    <td>{formatCurrency(tx.amount)}</td>
                    <td>{tx.tx_type}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <div>No refund matches yet.</div>
        )}
      </div>
    </section>
  );
}

function Row({ index, style, data }: ListChildComponentProps<RowData>) {
  const tx = data.items[index];
  const flags = tx.flags ?? [];
  const displayValue = data.merchantEdits[tx.id] ?? tx.display_merchant;
  const notesValue = data.notesEdits[tx.id] ?? tx.notes ?? "";

  const toggleFlag = (flag: Flag) => {
    const next = flags.includes(flag)
      ? flags.filter((item) => item !== flag)
      : [...flags, flag];
    void data.updateFlags(tx.id, next);
  };

  return (
    <div className="tx-grid tx-row" style={style}>
      <div>
        <input
          type="checkbox"
          checked={data.selectedIds.has(tx.id)}
          onChange={() => data.toggleSelected(tx.id)}
        />
      </div>
      <div>{tx.posted_date.slice(0, 10)}</div>
      <div>
        <input
          type="text"
          value={displayValue}
          onChange={(event) =>
            data.setMerchantEdits((prev) => ({
              ...prev,
              [tx.id]: event.target.value,
            }))
          }
          onBlur={() => {
            if (displayValue !== tx.display_merchant) {
              void data.updateMerchant(tx.id, displayValue);
            }
          }}
        />
      </div>
      <div>{formatCurrency(tx.amount)}</div>
      <div>
        <select
          value={tx.tx_type}
          onChange={(event) =>
            void data.updateTxType(
              tx.id,
              event.target.value as TransactionRecord["tx_type"]
            )
          }
        >
          {TX_TYPE_OPTIONS.map((type) => (
            <option key={type} value={type}>
              {type.replace("_", " ")}
            </option>
          ))}
        </select>
      </div>
      <div>
        <select
          value={tx.category ?? ""}
          onChange={(event) =>
            void data.updateCategory(
              tx.id,
              event.target.value
                ? (event.target.value as Category)
                : null
            )
          }
        >
          <option value="">Uncategorized</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>
      <div>
        <select
          value={tx.reimbursed_pct}
          onChange={(event) =>
            void data.updateReimbursed(tx.id, Number(event.target.value))
          }
        >
          {REIMBURSED_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}%
            </option>
          ))}
        </select>
      </div>
      <div className="tx-flags">
        {FLAG_OPTIONS.map((flag) => (
          <label key={flag} style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={flags.includes(flag)}
              onChange={() => toggleFlag(flag)}
            />
            {flag}
          </label>
        ))}
      </div>
      <div>
        <input
          type="text"
          value={notesValue}
          onChange={(event) =>
            data.setNotesEdits((prev) => ({
              ...prev,
              [tx.id]: event.target.value,
            }))
          }
          onBlur={() => {
            if (notesValue !== (tx.notes ?? "")) {
              void data.updateNotes(tx.id, notesValue);
            }
          }}
        />
      </div>
      <div>
        <button
          type="button"
          onClick={() => void data.applyMerchantRule(tx)}
          disabled={!tx.category}
        >
          Apply rule
        </button>
      </div>
    </div>
  );
}
