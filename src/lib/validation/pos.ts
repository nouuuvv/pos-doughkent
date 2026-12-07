import { z } from 'zod';

export const posQuantitySchema = z
  .number({ message: 'Jumlah harus berupa angka.' })
  .int('Jumlah harus berupa angka bulat.')
  .min(1, 'Jumlah minimal 1.')
  .max(999, 'Jumlah maksimal 999.');

export const posNotesSchema = z
  .string()
  .trim()
  .max(200, 'Catatan maksimal 200 karakter.');

export const posTaxRateSchema = z
  .number({ message: 'PPN harus berupa angka.' })
  .min(0, 'PPN minimal 0%.')
  .max(100, 'PPN maksimal 100%.');

export function validatePosDiscount(
  type: 'PERCENT' | 'FIXED',
  value: number,
  subtotal: number
): { valid: boolean; error?: string } {
  if (value < 0) return { valid: false, error: 'Diskon tidak boleh negatif.' };
  if (type === 'PERCENT' && value > 100) {
    return { valid: false, error: 'Diskon maksimal 100%.' };
  }
  if (type === 'FIXED' && value > subtotal) {
    return {
      valid: false,
      error: `Diskon tidak boleh melebihi subtotal Rp ${subtotal.toLocaleString('id-ID')}.`,
    };
  }
  return { valid: true };
}

export function isSuspiciousCashAmount(cashReceived: number, grandTotal: number): boolean {
  return grandTotal > 0 && cashReceived > grandTotal * 10 && cashReceived > 1_000_000;
}
