/**
 * Reusable Calculation & Formatting Utility for Puri Donuts POS
 * Handles Subtotal, Discount, PPN, Grand Total, and Cash Change calculations
 */

export type DiscountType = 'PERCENT' | 'FIXED';

export interface CalculationInput {
  items: Array<{ unitPrice: number; quantity: number }>;
  discountType?: DiscountType;
  discountValue?: number;
  taxRate?: number; // In percentage, e.g. 11 for 11%
}

export interface CalculationResult {
  subtotal: number;
  subtotalFormatted: string;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  discountAmountFormatted: string;
  amountAfterDiscount: number;
  amountAfterDiscountFormatted: string;
  taxRate: number;
  taxAmount: number;
  taxAmountFormatted: string;
  grandTotal: number;
  grandTotalFormatted: string;
}

/**
 * Format a numeric amount into Indonesian Rupiah (Rp XX.XXX)
 */
export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  return `Rp ${rounded.toLocaleString('id-ID')}`;
}

/**
 * Parse a raw string input into clean number
 */
export function parseRupiahInput(value: string): number {
  const clean = value.replace(/[^0-9]/g, '');
  return parseInt(clean, 10) || 0;
}

/**
 * Perform reactive calculations for POS transactions according to Section 4.2:
 * 1. subtotal = SUM(product.price * quantity)
 * 2. discountAmount = calculated discount
 * 3. amountAfterDiscount = subtotal - discountAmount
 * 4. taxAmount = amountAfterDiscount * (taxRate / 100)
 * 5. grandTotal = amountAfterDiscount + taxAmount
 */
export function calculateOrderTotals({
  items,
  discountType = 'PERCENT',
  discountValue = 0,
  taxRate = 0,
}: CalculationInput): CalculationResult {
  // 1. Subtotal
  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(0, item.quantity);
    const price = Math.max(0, item.unitPrice);
    return sum + price * qty;
  }, 0);

  // 2. Discount validation & computation
  const safeDiscountValue = Math.max(0, Number(discountValue) || 0);
  let discountAmount = 0;

  if (discountType === 'PERCENT') {
    // Percentage cannot exceed 100%
    const boundedPercent = Math.min(100, safeDiscountValue);
    discountAmount = Math.round((subtotal * boundedPercent) / 100);
  } else {
    // Fixed amount cannot exceed subtotal
    discountAmount = Math.min(subtotal, safeDiscountValue);
  }

  // 3. Amount after discount (cannot be negative)
  const amountAfterDiscount = Math.max(0, subtotal - discountAmount);

  // 4. Tax (PPN) percentage calculation (default 0%)
  const safeTaxRate = Math.max(0, Number(taxRate) || 0);
  const taxAmount = Math.round((amountAfterDiscount * safeTaxRate) / 100);

  // 5. Grand total
  const grandTotal = amountAfterDiscount + taxAmount;

  return {
    subtotal,
    subtotalFormatted: formatRupiah(subtotal),
    discountType,
    discountValue: safeDiscountValue,
    discountAmount,
    discountAmountFormatted: formatRupiah(discountAmount),
    amountAfterDiscount,
    amountAfterDiscountFormatted: formatRupiah(amountAfterDiscount),
    taxRate: safeTaxRate,
    taxAmount,
    taxAmountFormatted: formatRupiah(taxAmount),
    grandTotal,
    grandTotalFormatted: formatRupiah(grandTotal),
  };
}

/**
 * Calculate cash change and validation according to Section 3.1:
 * CHANGE = AMOUNT_RECEIVED - GRAND_TOTAL
 */
export function calculateCashChange(
  cashReceived: number,
  grandTotal: number
): {
  change: number;
  changeFormatted: string;
  isSufficient: boolean;
  shortfall: number;
} {
  const safeReceived = Math.max(0, cashReceived);
  const isSufficient = safeReceived >= grandTotal && grandTotal > 0;
  const change = isSufficient ? safeReceived - grandTotal : 0;
  const shortfall = !isSufficient ? Math.max(0, grandTotal - safeReceived) : 0;

  return {
    change,
    changeFormatted: formatRupiah(change),
    isSufficient,
    shortfall,
  };
}

/**
 * Generate sensible quick cash preset buttons based on grand total
 * Examples: Uang Pas, Rp 50.000, Rp 100.000, Rp 200.000
 */
export function getQuickCashPresets(grandTotal: number): number[] {
  if (grandTotal <= 0) return [];

  const presets = new Set<number>();
  // 1. Exact amount (Uang Pas)
  presets.add(grandTotal);

  // Common Indonesian denomination milestones
  const denominations = [20000, 50000, 100000, 200000, 300000, 500000];

  for (const denom of denominations) {
    if (denom >= grandTotal && presets.size < 4) {
      presets.add(denom);
    }
  }

  // Also next rounded 10k or 50k
  const nextRound50k = Math.ceil(grandTotal / 50000) * 50000;
  if (nextRound50k >= grandTotal && presets.size < 4) {
    presets.add(nextRound50k);
  }

  return Array.from(presets).sort((a, b) => a - b);
}
