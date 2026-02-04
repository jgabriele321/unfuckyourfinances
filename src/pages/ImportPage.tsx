import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { liveQuery } from "dexie";
import type { ColumnMapping } from "../data/types";
import { db } from "../data/db";
import { addTransactions, createImportRecord, getSavedMapping, saveMapping } from "../data/actions";
import { parseCsv } from "../features/import/parseCsv";
import { getHeaderSignature, mapRowsToTransactions } from "../features/import/transform";
import {
  applyMerchantRules,
  categorizeWithRulesAndCache,
} from "../features/openrouter/categorizePipeline";
import { DEFAULT_OPENROUTER_MODEL } from "../features/openrouter/constants";
import { getOpenRouterKey } from "../features/openrouter/settings";
import { applyRefundMatching } from "../features/import/refunds";
import { downloadBackup, exportBackup, importBackup } from "../features/backup/backup";

interface ParsedState {
  headers: string[];
  rows: Record<string, string>[];
}

const mappingFields: Array<{ key: keyof ColumnMapping; label: string }> = [
  { key: "date", label: "Date" },
  { key: "description", label: "Description" },
  { key: "amount", label: "Amount" },
  { key: "debit", label: "Debit" },
  { key: "credit", label: "Credit" },
  { key: "category", label: "Category (optional)" },
  { key: "type", label: "Type (optional)" },
];

export default function ImportPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedState | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [status, setStatus] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [autoCategorize, setAutoCategorize] = useState(true);
  const [model, setModel] = useState(DEFAULT_OPENROUTER_MODEL);
  const [imports, setImports] = useState<Array<{ id: string; file_name: string; imported_at: string }>>([]);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [backupFile, setBackupFile] = useState<File | null>(null);
  const [backupMode, setBackupMode] = useState<"merge" | "replace">("merge");
  const [isDragging, setIsDragging] = useState(false);
  const [toasts, setToasts] = useState<Array<{ id: string; message: string; type: "success" | "error" | "info" }>>([]);
  const [progress, setProgress] = useState<{ processed: number; total: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mappingReady = Boolean(
    mapping.date &&
      mapping.description &&
      (mapping.amount || mapping.debit || mapping.credit)
  );

  const headerSignature = useMemo(() => {
    return parsed ? getHeaderSignature(parsed.headers) : null;
  }, [parsed]);

  useEffect(() => {
    if (!headerSignature) return;
    void getSavedMapping(headerSignature).then((saved) => {
      if (saved) {
        setMapping(saved);
      }
    });
  }, [headerSignature]);

  useEffect(() => {
    let alive = true;
    const subscription = liveQuery(() => db.imports.toArray()).subscribe({
      next: (data) => {
        if (!alive) return;
        setImports(
          data.map((item) => ({
            id: item.id,
            file_name: item.file_name,
            imported_at: item.imported_at,
          }))
        );
      },
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  const previewRows = parsed?.rows.slice(0, 5) ?? [];

  const pushToast = (message: string, type: "success" | "error" | "info" = "info") => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 4000);
  };

  const handleFile = async (file: File | null) => {
    setSelectedFile(file);
    setStatus(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      const message = "Please select a .csv file.";
      setStatus(message);
      pushToast(message, "error");
      return;
    }
    setMapping({});

    try {
      const result = await parseCsv(file);
      setParsed(result);
      pushToast(`Loaded ${file.name}`, "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to parse CSV";
      setStatus(message);
      pushToast(message, "error");
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    await handleFile(file);
  };

  const handleMappingChange = (key: keyof ColumnMapping, value: string) => {
    setMapping((prev) => ({ ...prev, [key]: value || undefined }));
  };

  const handleExport = async () => {
    setBackupStatus("Preparing backup...");
    try {
      const payload = await exportBackup();
      downloadBackup(payload);
      setBackupStatus("Backup exported.");
      pushToast("Backup exported.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Backup failed";
      setBackupStatus(message);
      pushToast(message, "error");
    }
  };

  const handleBackupImport = async () => {
    if (!backupFile) return;
    setBackupStatus("Importing backup...");
    try {
      const text = await backupFile.text();
      const payload = JSON.parse(text);
      await importBackup(payload, backupMode);
      setBackupStatus(`Backup imported (${backupMode}).`);
      pushToast(`Backup imported (${backupMode}).`, "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Import failed";
      setBackupStatus(message);
      pushToast(message, "error");
    }
  };

  const handleDeleteImport = async (importId: string) => {
    setBackupStatus("Deleting import batch...");
    try {
      await db.transaction("rw", db.imports, db.transactions, db.transactions_raw, async () => {
        await db.transactions.where("import_id").equals(importId).delete();
        await db.transactions_raw.where("import_id").equals(importId).delete();
        await db.imports.delete(importId);
      });
      setBackupStatus("Import batch deleted.");
      pushToast("Import batch deleted.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Delete failed";
      setBackupStatus(message);
      pushToast(message, "error");
    }
  };

  const handleImport = async () => {
    if (!parsed || !selectedFile || !headerSignature) return;
    setIsImporting(true);
    setStatus(null);

    try {
      await saveMapping(headerSignature, mapping);
      const importRecord = await createImportRecord({
        file_name: selectedFile.name,
        header_signature: headerSignature,
        column_mapping_json: JSON.stringify(mapping),
      });

      const { transactions, rawRows } = mapRowsToTransactions(
        parsed.rows,
        mapping,
        importRecord.id
      );

      const merchantRules = await db.merchant_rules.toArray();
      let updated = applyMerchantRules(transactions, merchantRules);

      if (autoCategorize) {
        const apiKey = await getOpenRouterKey();
        if (!apiKey) {
          updated = applyRefundMatching(updated);
          await addTransactions(updated, rawRows);
          setStatus(
            `Imported ${updated.length} transactions. Add an OpenRouter API key to run AI categorization.`
          );
          pushToast("Imported. Add OpenRouter key to run AI categorization.", "info");
          return;
        }

        setStatus(
          `Imported ${updated.length} transactions. Running AI categorization...`
        );
        setProgress({ processed: 0, total: updated.length });

        const beforeCount = updated.filter((tx) => tx.category === null).length;
        updated = await categorizeWithRulesAndCache(
          {
            apiKey,
            model,
            onProgress: (info) => {
              setProgress({ processed: info.processed, total: info.total });
              setStatus(`Categorizing ${info.processed} / ${info.total}...`);
            },
          },
          updated,
          merchantRules
        );

        const afterCount = updated.filter((tx) => tx.category === null).length;
        const categorizedCount = Math.max(beforeCount - afterCount, 0);

        updated = applyRefundMatching(updated);
        await addTransactions(updated, rawRows);

        setStatus(
          `Imported ${updated.length} transactions. Categorized ${categorizedCount}.`
        );
        setProgress(null);
        pushToast(`Categorized ${categorizedCount} transactions`, "success");
        return;
      }

      updated = applyRefundMatching(updated);
      await addTransactions(updated, rawRows);
      setStatus(`Imported ${updated.length} transactions.`);
      pushToast(`Imported ${updated.length} transactions`, "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Import failed";
      setStatus(message);
      pushToast(message, "error");
    } finally {
      setIsImporting(false);
      setProgress(null);
    }
  };

  return (
    <section className="grid" aria-label="Import">
      {toasts.length ? (
        <div className="toast-stack">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast ${toast.type}`}>
              {toast.message}
            </div>
          ))}
        </div>
      ) : null}
      <header className="page-header">
        <div>
          <h1 className="page-title">Import CSVs</h1>
          <p className="page-subtitle">Upload one or more files and map columns.</p>
        </div>
      </header>

      <div className="card">
        <div
          className={`dropzone ${isDragging ? "dragging" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            const file = event.dataTransfer.files?.[0] ?? null;
            void handleFile(file);
          }}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileChange}
            style={{ display: "none" }}
          />
          <div style={{ fontWeight: 600 }}>Drag and drop CSV here</div>
          <div style={{ color: "#4a5a67" }}>or click to browse</div>
          {selectedFile ? <div style={{ marginTop: 8 }}>Selected: {selectedFile.name}</div> : null}
        </div>
        {status ? <div style={{ marginTop: 8 }}>{status}</div> : null}
        {progress ? (
          <div style={{ marginTop: 8 }}>
            Progress: {progress.processed} / {progress.total}
            <div className="progress-bar">
              <div
                className="progress-fill"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((progress.processed / Math.max(progress.total, 1)) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        ) : null}
      </div>

      {parsed ? (
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 12 }}>Column mapping</div>
          <div className="grid grid-2">
            {mappingFields.map((field) => (
              <label key={field.key} style={{ display: "grid", gap: 6 }}>
                <span>{field.label}</span>
                <select
                  value={mapping[field.key] ?? ""}
                  onChange={(event) =>
                    handleMappingChange(field.key, event.target.value)
                  }
                >
                  <option value="">Select column</option>
                  {parsed.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={handleImport}
            disabled={isImporting || !mappingReady}
            style={{ marginTop: 16 }}
          >
            {isImporting ? "Importing..." : "Import rows"}
          </button>
          <div style={{ marginTop: 16, display: "grid", gap: 8 }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={autoCategorize}
                onChange={(event) => setAutoCategorize(event.target.checked)}
              />
              Run AI categorization after import
            </label>
            <label style={{ display: "grid", gap: 6, maxWidth: 360 }}>
              <span>OpenRouter model</span>
              <input
                type="text"
                value={model}
                onChange={(event) => setModel(event.target.value)}
              />
            </label>
          </div>
          {!mappingReady ? (
            <div style={{ marginTop: 8, color: "#9b3b2f" }}>
              Select date, description, and amount (or debit/credit) before importing.
            </div>
          ) : null}
        </div>
      ) : null}

      {previewRows.length ? (
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 12 }}>Preview rows</div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {parsed?.headers.map((header) => (
                  <th
                    key={header}
                    style={{ textAlign: "left", padding: "4px 8px" }}
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {previewRows.map((row, index) => (
                <tr key={`${index}-${row[parsed?.headers[0] ?? ""]}`}>
                  {parsed?.headers.map((header) => (
                    <td key={header} style={{ padding: "4px 8px" }}>
                      {row[header]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Backup & Restore</div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <button type="button" onClick={handleExport}>
            Export backup
          </button>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Import backup</span>
            <input
              type="file"
              accept=".json"
              onChange={(event) => setBackupFile(event.target.files?.[0] ?? null)}
            />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Mode</span>
            <select
              value={backupMode}
              onChange={(event) =>
                setBackupMode(event.target.value as "merge" | "replace")
              }
            >
              <option value="merge">Merge</option>
              <option value="replace">Replace</option>
            </select>
          </label>
          <button type="button" onClick={handleBackupImport} disabled={!backupFile}>
            Import backup
          </button>
        </div>
        {backupStatus ? <div style={{ marginTop: 8 }}>{backupStatus}</div> : null}
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Import batches</div>
        {imports.length ? (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>File</th>
                <th style={{ textAlign: "left" }}>Imported</th>
                <th style={{ textAlign: "left" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {imports.map((item) => (
                <tr key={item.id}>
                  <td>{item.file_name}</td>
                  <td>{item.imported_at.slice(0, 10)}</td>
                  <td>
                    <button type="button" onClick={() => void handleDeleteImport(item.id)}>
                      Delete batch
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div>No imports yet.</div>
        )}
      </div>
    </section>
  );
}
