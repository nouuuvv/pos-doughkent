import { z } from 'zod';

export const ID_MOBILE_REGEX = /^(\+62|62|0)8[1-9][0-9]{7,11}$/;
export const ID_LANDLINE_OR_MOBILE_REGEX = /^(\+62|62|0)[1-9][0-9]{7,12}$/;

export function stripPhoneSeparators(raw: string): string {
  return raw.trim().replace(/[\s\-()]/g, '');
}

/** Normalizes a valid Indonesian mobile number to 08xx format. */
export function normalizeMobileTo08(raw: string): string {
  const clean = stripPhoneSeparators(raw);
  if (clean.startsWith('+62')) return `0${clean.slice(3)}`;
  if (clean.startsWith('62')) return `0${clean.slice(2)}`;
  return clean;
}

/** Normalizes a valid Indonesian mobile number to 628xx format (for WhatsApp). */
export function normalizeMobileTo62(raw: string): string {
  const clean = stripPhoneSeparators(raw);
  if (clean.startsWith('+62')) return clean.slice(1);
  if (clean.startsWith('0')) return `62${clean.slice(1)}`;
  return clean;
}

export function hasLetterOrDigit(value: string): boolean {
  return /[a-zA-Z0-9]/.test(value);
}

export function normalizeWebsiteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function zodToFieldErrors(error: z.ZodError): Record<string, string> {
  const map: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_form';
    if (!map[key]) map[key] = issue.message;
  }
  return map;
}
