# Security and Privacy

## Data Storage
- All app data is stored locally in the browser using IndexedDB (Dexie).
- Clearing browser data or switching browsers will remove the data unless you export backups.

## OpenRouter Usage
- OpenRouter calls are made directly from the client.
- If AI features are enabled, transaction data is sent to OpenRouter for categorization or coaching.
- The OpenRouter API key is stored locally in IndexedDB.

## Recommended Practices
- Use a dedicated OpenRouter key for this app.
- Do not expose the dev server to public networks.
- Export backups regularly.

## Threat Model (v1)
- The app assumes a single-user local machine.
- No authentication or multi-user access is implemented.
- No server-side storage or encryption is used by default.

## Future Hardening Ideas
- Optional server proxy for OpenRouter calls.
- Encrypt backups at rest.
- Add a local passcode or device-based encryption.
