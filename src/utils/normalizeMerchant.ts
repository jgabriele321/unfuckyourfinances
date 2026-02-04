const TOKEN_STRIP_PATTERNS = [
  /^SQ\s*\*/i,
  /^PAYPAL\s*/i,
  /^TST\s*/i,
  /^UBER\s*\*?TRIP/i,
  /^APPLE\.COM\/(BILL|US)/i,
];

const STORE_NUMBER_PATTERN = /\b\d{3,}\b/g;

export function normalizeMerchant(raw: string): string {
  if (!raw) return "";
  let value = raw.toUpperCase();
  value = value.replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, " ");
  value = value.replace(STORE_NUMBER_PATTERN, " ");
  value = value.replace(/\s+/g, " ").trim();

  for (const pattern of TOKEN_STRIP_PATTERNS) {
    if (pattern.test(value)) {
      value = value.replace(pattern, "");
    }
  }

  return value.replace(/\s+/g, " ").trim();
}
