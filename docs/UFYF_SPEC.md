# Un-Fuck-Your-Finances (UFYF) - Living Spec

## One-liner
A single-user, local-first web app that ingests monthly bank/credit-card CSVs, auto-categorizes transactions via OpenRouter, surfaces blunt dashboards, detects recurring charges/subscriptions, and generates a firm AI checklist to cut spending and cancel waste.

## Success Criteria (Month 2)
- User feels "less underwater" and realizes ~ $2,000/month improvement from:
- Canceling subscriptions (detected + marked canceled)
- Reducing leak categories (tracked month-over-month)

## Non-goals (v1)
- No bank integrations (CSV only)
- No tax calculations (user inputs post-tax monthly income)
- No multi-user accounts
- No transaction splitting (except reimbursed % adjustments)
- No complex rules engine (only merchant->category mapping)

## Core User Flow (Monthly Habit)
1. Open app -> Dashboard (truth numbers + charts)
2. Import CSVs (multiple banks/cards)
3. AI categorizes uncategorized (canonical categories)
4. Transactions page: fix miscats, edit merchants, bulk actions
5. Recurring page: review candidates, cancel workflow, mark canceled
6. Coach page: ranked checklist of highest-impact actions
7. Next month: repeat; compare this month vs 12-month average and last month

## Key Pages (MVP)

### Implementation Notes (as of 2026-02-04)
- Dashboard includes charts for category donut, category bar, daily spend line, and top merchants bar.
- A fifth truth tile is implemented as "Potential savings" (subscriptions + leak spend).
- Transactions page includes tx type overrides, flags, notes, and a refund matches panel.
- Import page includes drag/drop, backup export/import, and delete import batch controls.
- Coach page includes an OpenRouter key test button.
### Dashboard (Honest Overview)
- 5 Truth Numbers (required):
  - Avg monthly spend (last 12 months)
  - Amount spent last month (last 30 days)
  - Subscriptions total (last 30 days)
  - Leak spend
  - Potential savings (subscriptions + leak spend)
- Spend by category table: This month vs 12-month average
- Charts: category donut, category bar (this month vs 12-mo avg), daily spend line
- Top merchants bar chart (last 30 days)
- Inputs: monthly post-tax income, target savings (default 2000)
- Motivation block:
  - "If you keep spending at this rate, you'll burn $X/year."
  - "Top 3 categories are $X, $Y, $Z."
  - "You can reclaim $X/mo by canceling top recurring candidates."

### Import
- Upload 1+ CSVs for any date range
- Per-file mapping UI; remember mapping by header signature
- Normalize into unified ledger
- Run exclude filters (payments/transfers/refunds) before metrics
- Backup export/import and delete import batch controls

### Transactions (QuickBooks vibes)
- Table columns: Date, Merchant (editable), Amount, Tx type, Category, Reimbursed %, Flags, Notes
- Inline edits: merchant, tx type, category, reimbursed %, flags, notes
- Bulk actions: set category, reimbursed %, add flag
- Filters: date range, category, merchant search, amount min/max, tx type, needs review, flagged leak, uncategorized, refund matches
- Refund matches panel: shows matched refund pairs

### Recurring & Subscriptions
- Recurring candidates list with frequency, typical amount, occurrences, last seen, next expected, annualized cost, confidence
- Tag: subscription / utility / other (manual override)
- Canceled checkbox + date
- Cancel assistant panel (manual steps + optional email template)
- Group details panel with recent transactions

### Coach (Blunt but Nice)
- Ranked checklist items: title, impact estimate, reason, steps
- Actions: mark done, snooze 7 days
- Tone: firm, direct, supportive; no shame
- OpenRouter key test button

## Data Model (Local DB)
### Tables
- imports: id, file_name, source_label, imported_at, date_min/date_max, raw_hash (opt), column_mapping_json
- transactions_raw (optional): id, import_id, raw_json, raw_date, raw_amount, raw_description, parse_status
- transactions: id, import_id, posted_date, amount, merchant_raw, merchant_norm, display_merchant, category, category_source, ai_confidence, ai_reason, reimbursed_pct, notes, flags, tx_type, excluded_from_spend, matched_refund_group_id
- merchant_rules: id, merchant_norm_match, category, created_at
- recurring_groups: id, merchant_norm, display_name, frequency, typical_amount, amount_variability, occurrences, last_seen, next_expected, annualized_cost, confidence_score, is_subscription, is_utility, is_canceled, canceled_at, notes
- settings: id (singleton), canonical_categories, openrouter_api_key, monthly_post_tax_income, target_monthly_savings
- coach_actions: id, created_at, title, impact_estimate_monthly, reason, steps_json, status, snoozed_until

## CSV Ingestion & Normalization
- Mapping UI: date, description, amount OR debit+credit, optional category
- Save mapping by header signature
- Amount rules:
  - Single amount: keep sign if credits are negative; else convert credits to negative
  - Debit/credit columns: spend positive, credit/refund negative
- Tx type classification (exclude from spend): payment, transfer, refund
- Refund handling:
  - Match refund to original within +/- 60 days, same merchant_norm and amount (tolerance 0.01)
  - If matched: exclude both; else exclude refund only
- Reimbursed handling:
  - effective_spend = amount * (1 - reimbursed_pct/100)
  - No automatic reimbursement matching

## Merchant Normalization
normalizeMerchant(raw):
- Uppercase, remove punctuation, remove store numbers/city/state tokens, collapse whitespace
- Strip patterns like "SQ *", "PAYPAL ", "TST", "UBER *TRIP", "APPLE.COM/BILL"
- Keep raw + normalized + editable display

## Recurring Detection (Candidates + Confidence)
- Cluster by merchant_norm
- Cadence detection:
  - weekly: 6-8 days (>=4 occurrences)
  - monthly: 28-35 days (>=3 occurrences)
  - yearly: 330-400 days (>=2 occurrences)
- Amount stability: stddev < 5% or < $2 for constant-ish
- Confidence score (0-100): cadence 0-50, occurrences 0-20, amount stability 0-20, recency 0-10
- Subscription tagging:
  - monthly cadence + stable amount + not utility keywords
  - user override allowed
- Canceled groups hidden from active subscriptions after 30 days not seen

## Metrics Definitions (Dashboard)
- This month: last 30 days relative to today
- Last month amount: same last-30-days window
- 12-month average: average monthly spend across last 365 days (prefer calendar months)
- Spend impact:
  - amount > 0
  - excluded_from_spend = false
  - tx_type not in {payment, transfer, refund}
  - effective_spend = amount * (1 - reimbursed_pct/100)
- Cash withdrawals are counted as spend under their category
- Subscriptions total (last 30 days): sum for recurring groups tagged subscription and seen within the last 30 days (canceled if not seen recently)
- Leak spend:
  - categories: Dining, Coffee, Transportation, Shopping
  - plus top discretionary merchants by frequency

## OpenRouter Integration
### Categorizer prompt (batch)
System:
- You are a financial transaction categorization engine.
- Return ONLY valid JSON. No markdown. No commentary.
- Choose categories ONLY from provided list.
- If uncertain: "Other" with low confidence.
- Reason <= 10 words.

User template: see product brief; batch size start 100.

Hardening:
- Validate JSON via AJV
- On failure: retry once with strict prompt, else fallback to Other
- Enforce reason word limit locally (truncate to 10)

### Coach prompt (monthly plan)
System:
- You are a blunt-but-kind financial coach.
- Return ONLY valid JSON. No markdown. No commentary.
- Do NOT ask questions; make reasonable assumptions.
- Each action: title, impact_estimate_monthly, reason (<= 18 words), steps (3-6 bullets)
- Prioritize highest impact; tone firm/supportive

### Strict retry prompt
If schema validation fails, retry once with:
"Your last response was INVALID. Return ONLY JSON matching the schema exactly: ..."

## JSON Schemas
### Categorizer response schema
- Top-level: { results: [ { id, category, confidence, reason } ] }
- category enum: Housing, Utilities, Subscriptions, Groceries, Dining, Coffee, Transportation, Travel, Health, Shopping, Debt, Investing, Taxes, Fees, Gifts, Other
- confidence: 0..1
- reason: 1..80 chars, <= 10 words

### Coach response schema
- Top-level: { actions: [ { title, impact_estimate_monthly, reason, steps } ] }
- actions: min 3, max 12
- steps: min 3, max 6

## Tech Stack Recommendation
- Frontend: React + TypeScript + Vite
- UI: TanStack Table
- Charts: Chart.js or ECharts
- Storage: IndexedDB (Dexie)
- CSV parsing: PapaParse
- Backend: minimal Node/Express or Go static server
- Deployment: Docker-compose + Cloudflare Tunnel

## Epics and Done-When Tests
Epic 0 - Repo & baseline
- 0.1 Scaffold app: Vite + React + TS, routing, layout shell
  - Done: app runs, page nav works, lint + typecheck pass
- 0.2 Core UI components: table wrapper, modal, toast, dropzone, charts wrapper
  - Done: component library demo page exists

Epic 1 - Local database & persistence
- 1.1 Dexie schema + access layer: CRUD persists across refresh
- 1.2 Backup export: .ufyf.json; re-import restores counts
- 1.3 Backup import: version validate; merge vs replace
- 1.4 Delete import batch: removes tx + metrics update

Epic 2 - CSV import & mapping
- 2.1 CSV parser + upload (PapaParse) with preview
- 2.2 Mapping UI (save by header signature)
- 2.3 Normalize amount + sign rules
- 2.4 Merchant normalization function
- 2.5 Tx type classification (payment/transfer/refund/cash withdrawal)
- 2.6 Refund matching & exclusion

Epic 3 - Metrics engine
- 3.1 Deterministic computeMetrics(now, transactions, recurring_groups, settings)
- 3.2 Reimbursed % spend impact
- 3.3 Category table (this month vs 12mo avg)

Epic 4 - Dashboard UI
- 4.1 Truth numbers panel (5 tiles)
- 4.2 Charts
- 4.3 Leak spend definition implementation

Epic 5 - Transactions page
- 5.1 Transaction table with inline edits
- 5.2 Filters (bookmarkable)
- 5.3 Bulk actions (fast)
- 5.4 Merchant display name editing (stable merchant_norm)

Epic 6 - OpenRouter categorizer
- 6.1 Settings: store API key locally + test call
- 6.2 Categorization worker + schema validation
- 6.3 Merchant rule mapping
- 6.4 Error handling & retry

Epic 7 - Recurring detection
- 7.1 Recurring detector engine + confidence
- 7.2 Recurring groups UI
- 7.3 Tagging + cancellation checkbox

Epic 8 - Coach
- 8.1 Coach input payload builder
- 8.2 OpenRouter coach call + schema validation
- 8.3 Action UX (done/snooze)

Epic 9 - Performance & polish
- 9.1 Large dataset performance (20k tx)
- 9.2 UX polish
- 9.3 QA checklist

## Implementation Notes
- Use a single computeMetrics(transactions, now) to derive dashboard numbers
- Normalize merchants with normalizeMerchant(raw)
- Store excluded_from_spend as boolean; allow user override
- Build import batch deletion to undo mistakes
- OpenRouter response parsing must be strict
- Log AI request metadata locally (counts, cost estimates, errors) without storing raw prompts unless user opts in
