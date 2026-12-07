/**
 * Customer loyalty tier thresholds and progress helper.
 * Source of truth: public.calculate_customer_loyalty_tier(uuid) in Supabase Postgres.
 */
export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold';

export const TIERS: readonly { name: LoyaltyTier; minSpend: number }[] = [
  { name: 'Bronze', minSpend: 0 },
  { name: 'Silver', minSpend: 500_000 },
  { name: 'Gold', minSpend: 2_000_000 },
] as const;

export interface NextTierProgress {
  current: LoyaltyTier;
  next: LoyaltyTier | null;
  remaining: number;
  percent: number;
}

export function tierFromSpend(totalSpend: number): LoyaltyTier {
  const spend = Math.max(0, Number.isFinite(totalSpend) ? totalSpend : 0);
  if (spend >= 2_000_000) return 'Gold';
  if (spend >= 500_000) return 'Silver';
  return 'Bronze';
}

function normalizeStoredTier(raw: string | null | undefined): LoyaltyTier {
  const upper = String(raw ?? '').toUpperCase();
  if (upper === 'GOLD') return 'Gold';
  if (upper === 'SILVER') return 'Silver';
  return 'Bronze';
}

/**
 * Single source of truth for displaying a customer's loyalty badge & progress bar.
 * Current level is always the stored tier; progress/remaining come from totalSpend.
 */
export function getLoyaltyView(
  storedTier: string | null | undefined,
  totalSpend: number
): NextTierProgress {
  const current = normalizeStoredTier(storedTier);
  const spend = Math.max(0, Number.isFinite(totalSpend) ? totalSpend : 0);
  const computed = tierFromSpend(spend);

  if (process.env.NODE_ENV === 'development' && computed !== current) {
    console.warn(
      `[loyalty] Stored tier "${current}" differs from spend-derived tier "${computed}" (total_spend=${spend}).`
    );
  }

  if (current === 'Gold') {
    return { current: 'Gold', next: null, remaining: 0, percent: 100 };
  }
  if (current === 'Silver') {
    const remaining = Math.max(0, 2_000_000 - spend);
    const percent = Math.min(100, Math.max(0, Math.round(((spend - 500_000) / 1_500_000) * 100)));
    return { current: 'Silver', next: 'Gold', remaining, percent };
  }
  const remaining = Math.max(0, 500_000 - spend);
  const percent = Math.min(100, Math.max(0, Math.round((spend / 500_000) * 100)));
  return { current: 'Bronze', next: 'Silver', remaining, percent };
}

export function getNextTierProgress(totalSpend: number): NextTierProgress {
  const spend = Math.max(0, Number.isFinite(totalSpend) ? totalSpend : 0);

  if (spend >= 2_000_000) {
    return { current: 'Gold', next: null, remaining: 0, percent: 100 };
  }
  if (spend >= 500_000) {
    const remaining = 2_000_000 - spend;
    const percent = Math.min(100, Math.max(0, Math.round(((spend - 500_000) / 1_500_000) * 100)));
    return { current: 'Silver', next: 'Gold', remaining, percent };
  }
  const remaining = 500_000 - spend;
  const percent = Math.min(100, Math.max(0, Math.round((spend / 500_000) * 100)));
  return { current: 'Bronze', next: 'Silver', remaining, percent };
}
