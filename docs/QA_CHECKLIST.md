# QA Checklist

Use this list to validate each release with real CSVs.

## Import
- Import 3 CSVs from different banks without crashing.
- Mapping UI correctly remembers header signature.
- Debit/credit columns correctly produce positive spend and negative credits.
- Refund matching: matched refund + original are excluded from spend.
- Unmatched refunds are excluded from spend.

## Transactions
- Inline edits: merchant, category, reimbursed %, notes, flags persist after refresh.
- Tx type overrides update excluded_from_spend correctly.
- Filters: search, category, amount min/max, date range, tx type, flags work as expected.
- Bulk actions update 50 rows in <200ms.

## Recurring
- Run detection and verify known subscriptions are detected (>80 confidence).
- Mark a subscription canceled and verify after 30 days not seen it is treated as inactive.
- Edit display name and verify merchant_norm clustering remains intact.

## Dashboard
- Truth numbers update immediately after edits/import.
- Category table matches expected totals for fixture dataset.
- Leak spend matches discretionary categories + top merchants.

## Coach
- Generate plan returns 3-12 actions.
- Actions can be marked done and snoozed.
- Snoozed actions reappear after 7 days.

## Backup
- Export produces a .ufyf.json file.
- Replace import restores counts exactly.
- Merge import adds rows without crashes.

## Performance
- Load 20k transactions without UI stalling.
- Transactions table remains responsive.
