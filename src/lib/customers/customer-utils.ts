/**
 * Utilities for customer phone search normalization and UTF-8 BOM CSV export.
 */

export function buildPhoneSearchVariants(query: string): string[] {
  const clean = query.trim();
  if (!clean) return [];
  const digits = clean.replace(/\D/g, '');
  const variants = new Set<string>([clean]);
  if (digits.length >= 3) {
    variants.add(digits);
    if (digits.startsWith('0')) {
      variants.add(`62${digits.slice(1)}`);
      variants.add(`+62${digits.slice(1)}`);
    } else if (digits.startsWith('62')) {
      variants.add(`0${digits.slice(2)}`);
      variants.add(`+${digits}`);
    }
  }
  return Array.from(variants);
}

export function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvWithBom(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}
