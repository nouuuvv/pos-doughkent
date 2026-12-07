export interface SalesDeltaInput {
  current: number;
  previous: number;
  isPeriodComplete: boolean;
  emptyInProgressLabel?: string;
}

export interface SalesDeltaResult {
  showArrow: boolean;
  direction: 'up' | 'down' | 'flat';
  text: string | null;
}

/**
 * Delta rule:
 * - Show percentage delta ONLY when previous > 0 AND (current > 0 OR isPeriodComplete).
 * - Never show "-100%" for an in-progress period with 0 sales; show neutral copy instead.
 */
export function formatSalesDelta({
  current,
  previous,
  isPeriodComplete,
  emptyInProgressLabel = 'Belum ada penjualan hari ini',
}: SalesDeltaInput): SalesDeltaResult {
  if (!isPeriodComplete && current <= 0) {
    return { showArrow: false, direction: 'flat', text: emptyInProgressLabel };
  }
  if (previous <= 0) {
    return { showArrow: false, direction: 'flat', text: null };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) {
    return { showArrow: false, direction: 'flat', text: 'Sama seperti periode sebelumnya' };
  }
  const sign = pct > 0 ? '+' : '';
  return {
    showArrow: true,
    direction: pct > 0 ? 'up' : 'down',
    text: `${sign}${pct}% vs periode sebelumnya`,
  };
}

export interface PaymentShareInput {
  key: string;
  label: string;
  amount: number;
}

export interface PaymentShareNormalized extends PaymentShareInput {
  percent: number;
}

/**
 * Normalizes payment method amounts so positive shares sum to exactly 100%
 * using largest-remainder rounding.
 */
export function normalizePaymentShares(
  items: readonly PaymentShareInput[]
): PaymentShareNormalized[] {
  const positive = items.filter((it) => it.amount > 0);
  const total = positive.reduce((sum, it) => sum + it.amount, 0);
  if (total <= 0) return [];

  const exact = positive.map((it) => {
    const raw = (it.amount / total) * 100;
    const floor = Math.floor(raw);
    return { item: it, floor, remainder: raw - floor };
  });

  let remaining = 100 - exact.reduce((sum, e) => sum + e.floor, 0);
  const byRemainder = [...exact].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < byRemainder.length && remaining > 0; i += 1) {
    byRemainder[i].floor += 1;
    remaining -= 1;
  }

  return exact.map((e) => ({
    ...e.item,
    percent: e.floor,
  }));
}
