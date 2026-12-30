import type {
  InventoryFineStatus,
  InventoryFineStudent,
  InventoryTransactionType,
} from '@/types/inventory';

/**
 * Generates one idempotency id per form session.
 *
 * Call this when a form opens and keep the value until the request succeeds.
 * Generating a fresh id per tap would defeat the backend's requestId guard and
 * allow double issues / double returns on a retry.
 */
export const newRequestId = (): string => {
  const cryptoApi = globalThis.crypto as
    | { randomUUID?: () => string }
    | undefined;
  if (typeof cryptoApi?.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  const random = () => Math.random().toString(36).slice(2, 10);
  return `req-${Date.now().toString(36)}-${random()}-${random()}`;
};

export const parsePositiveInt = (text: string): number | null => {
  const cleaned = text.replace(/,/g, '').trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isSafeInteger(value) || value < 1) return null;
  return value;
};

export const parseNonNegativeInt = (text: string): number | null => {
  const cleaned = text.replace(/,/g, '').trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isSafeInteger(value) || value < 0) return null;
  return value;
};

export const parseSignedNonZeroInt = (text: string): number | null => {
  const cleaned = text.replace(/,/g, '').trim();
  if (!/^[+-]?\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isSafeInteger(value) || value === 0) return null;
  return value;
};

export const transactionTypeLabel: Record<
  InventoryTransactionType,
  string
> = {
  Purchase: 'Purchase',
  Issue: 'Issue',
  Return: 'Return',
  WriteOff: 'Write-off',
  Adjustment: 'Adjustment',
};

export const transactionTypeTone: Record<
  InventoryTransactionType,
  string
> = {
  Purchase: '#16A34A',
  Issue: '#2563EB',
  Return: '#0891B2',
  WriteOff: '#DC2626',
  Adjustment: '#D97706',
};

export const inventoryFineStatusTone: Record<InventoryFineStatus, string> = {
  Pending: '#D97706',
  Paid: '#16A34A',
  Waived: '#6B7280',
};

export const formatStudentSection = (
  section: InventoryFineStudent['section'] | null | undefined,
): string => {
  if (!section) return 'No class/section';
  return `${section.className} · ${section.name} · ${section.academicYearLabel}`;
};

/** Instant rendered in the school's timezone (Asia/Kolkata), never device-local. */
export const formatInventoryDateTime = (value: Date | string): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
