/**
 * Pure parsing & formatting helpers for MoneyInput and NumberInput.
 */

export function formatMoneyDisplay(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '';
  const intVal = Math.max(0, Math.round(value));
  return intVal.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseMoneyInput(raw: string, max?: number): number | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  // Strip leading zeros ("00012" -> 12, "0" -> 0)
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  if (typeof max === 'number' && parsed > max) return max;
  return parsed;
}

export function parseNumberInput(
  raw: string,
  options?: { allowDecimals?: boolean; min?: number; max?: number }
): number | null {
  const allowDecimals = options?.allowDecimals ?? false;
  const cleaned = allowDecimals
    ? raw.replace(/,/g, '.').replace(/[^0-9.]/g, '')
    : raw.replace(/\D/g, '');

  if (!cleaned) return null;

  let normalized = cleaned;
  if (allowDecimals) {
    const firstDot = cleaned.indexOf('.');
    if (firstDot !== -1) {
      normalized =
        cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
    }
  }

  const parsed = allowDecimals ? Number.parseFloat(normalized) : Number.parseInt(normalized, 10);
  if (!Number.isFinite(parsed)) return null;

  let result = parsed;
  if (typeof options?.min === 'number' && result < options.min) result = options.min;
  if (typeof options?.max === 'number' && result > options.max) result = options.max;
  return result;
}
