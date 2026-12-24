/**
 * Timeouts for the calls whose work legitimately outlasts the default 15s.
 * Mirrors app/src/api/timeouts.ts.
 */
export const MAIL_REQUEST_TIMEOUT_MS = 160_000;
export const ROSTER_IMPORT_TIMEOUT_MS = 120_000;
export const INVOICE_GENERATION_TIMEOUT_MS = 300_000;
export const IMAGE_UPLOAD_TIMEOUT_MS = 60_000;
export const ADMIN_REQUEST_TIMEOUT_MS = 60_000;
