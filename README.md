# UFYF (Un-Fuck-Your-Finances)

A single-user, local-first web app that ingests monthly bank/credit-card CSVs, auto-categorizes transactions via OpenRouter, surfaces blunt dashboards, detects recurring charges/subscriptions, and generates a firm AI checklist to cut spending and cancel waste.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Core Flow
1. Import CSVs (multiple banks/cards).
2. Map columns once per CSV header signature.
3. Auto-categorize uncategorized transactions (OpenRouter) or categorize manually.
4. Review and edit transactions, add flags/notes, apply merchant rules.
5. Run recurring detection, tag subscriptions, mark cancellations.
6. Generate a coach plan and track actions.
7. Export backup / import backup when needed.

## Data Storage and Privacy
- Data is stored locally in the browser via IndexedDB (Dexie).
- OpenRouter calls are made directly from the client. If you use AI categorization or coach, transaction data is sent to OpenRouter.
- OpenRouter API key is stored locally in IndexedDB.
- Clearing browser storage or switching browsers will remove data (unless you export backups).

## CSV Import and Normalization
- Mapping UI supports date, description, amount OR debit + credit, optional category/type.
- Mappings are saved per header signature.
- Amount rules:
  - Single amount column: keep sign as provided.
  - Debit/credit columns: debit becomes positive, credit becomes negative.
- Transaction type heuristics:
  - Payments, transfers, refunds are excluded from spend by default.
  - Cash withdrawals are classified separately and counted as spend.
- Refund matching:
  - Matches refunds to original charges within +/- 60 days by merchant + amount.
  - If matched, both refund and original are excluded from spend.
  - If unmatched, refund is excluded from spend.

## AI Categorization (OpenRouter)
- Only uncategorized transactions are sent.
- Merchant rules are applied before AI calls.
- Batching defaults to 100 transactions; responses are schema-validated.
- If schema fails, a strict retry is issued. Fallback sets category to "Other".
- Caching by `merchant_norm + amount_bucket` reduces repeat calls.

## Recurring Detection
- Cadence detection:
  - Weekly: 6-8 day intervals (>=4 occurrences)
  - Monthly: 28-35 day intervals (>=3 occurrences)
  - Yearly: 330-400 day intervals (>=2 occurrences)
- Confidence score 0-100 combines cadence, occurrences, amount stability, recency.
- Subscription tagging:
  - Monthly cadence + stable amount + not utility keywords.
- Canceled subscriptions:
  - If a subscription is not seen in the last 30 days, it is treated as inactive.

## Coach
- Coach payload is generated from:
  - 30-day spend totals
  - 12-month averages
  - recurring candidates
  - leak categories and merchants
  - month-over-month category deltas
- Actions are stored locally, with done/snooze tracking.

## Metrics Definitions
- This month: last 30 days relative to today.
- Last month: the 30 days before this month.
- 12-month average: average by calendar month when available, otherwise rolling months.
- Effective spend: `amount * (1 - reimbursed_pct/100)`.
- Subscriptions total: recurring groups tagged subscription and seen within the last 30 days.
- Leak spend: categories Dining, Coffee, Transportation, Shopping + top discretionary merchants.

## Backup and Restore
- Export creates a `.ufyf.json` backup containing all tables.
- Import supports merge or replace:
  - Merge: appends/updates by primary keys.
  - Replace: clears all tables and restores from backup.

## Dev Commands
```bash
npm run dev
npm run typecheck
npm run lint
npm run build
```

## Known Limitations (v1)
- CSV only (no bank integrations).
- No tax calculations.
- Single user only.
- No transaction splitting (except reimbursed % adjustment).
- No server-side proxy for OpenRouter (client-side only).

## Troubleshooting
- "Chunk larger than 500 kB" warning: caused by charts library. It is safe for v1.
- Import fails: check column mapping and ensure CSV headers match saved mapping.
- OpenRouter key issues: use "Test key" in Coach page.

## Repository Docs
- `docs/UFYF_SPEC.md` - product brief and epics.
- `docs/DEPLOYMENT.md` - deployment options and Cloudflare Tunnel notes.
- `docs/SECURITY.md` - data handling, privacy, and threat model.
- `docs/QA_CHECKLIST.md` - release QA checklist.
