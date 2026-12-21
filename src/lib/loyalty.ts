import type { LoyaltyThresholds } from '@/types/settings';

/**
 * Customer loyalty tier thresholds and progress helper.
 * Source of truth: public.loyalty_tier_for_spend(numeric) in Supabase Postgres.
 */
export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold';

export const DEFAULT_LOYALTY_THRESHOLDS: LoyaltyThresholds = {
  silverMin: 500_000,
  goldMin: 2_000_000,
};

export interface NextTierProgress {
  current: LoyaltyTier;
  next: LoyaltyTier | null;
  remaining: number;
  percent: number;
}

export function tierFromSpend(
  totalSpend: number,
  thresholds: LoyaltyThresholds = DEFAULT_LOYALTY_THRESHOLDS
): LoyaltyTier {
  const spend = Math.max(0, Number.isFinite(totalSpend) ? totalSpend : 0);
  if (spend >= thresholds.goldMin) return 'Gold';
  if (spend >= thresholds.silverMin) return 'Silver';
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
  totalSpend: number,
  thresholds: LoyaltyThresholds = DEFAULT_LOYALTY_THRESHOLDS
): NextTierProgress {
  const current = normalizeStoredTier(storedTier);
  const spend = Math.max(0, Number.isFinite(totalSpend) ? totalSpend : 0);
  const computed = tierFromSpend(spend, thresholds);

  if (process.env.NODE_ENV === 'development' && computed !== current) {
    console.warn(
      `[loyalty] Stored tier "${current}" differs from spend-derived tier "${computed}" (total_spend=${spend}).`
    );
  }

  if (current === 'Gold') {
    return { current: 'Gold', next: null, remaining: 0, percent: 100 };
  }
  if (current === 'Silver') {
    const span = Math.max(1, thresholds.goldMin - thresholds.silverMin);
    const remaining = Math.max(0, thresholds.goldMin - spend);
    const percent = Math.min(100, Math.max(0, Math.round(((spend - thresholds.silverMin) / span) * 100)));
    return { current: 'Silver', next: 'Gold', remaining, percent };
  }
  const silverSpan = Math.max(1, thresholds.silverMin);
  const remaining = Math.max(0, thresholds.silverMin - spend);
  const percent = Math.min(100, Math.max(0, Math.round((spend / silverSpan) * 100)));
  return { current: 'Bronze', next: 'Silver', remaining, percent };
}

export function getNextTierProgress(
  totalSpend: number,
  thresholds: LoyaltyThresholds = DEFAULT_LOYALTY_THRESHOLDS
): NextTierProgress {
  const spend = Math.max(0, Number.isFinite(totalSpend) ? totalSpend : 0);

  if (spend >= thresholds.goldMin) {
    return { current: 'Gold', next: null, remaining: 0, percent: 100 };
  }
  if (spend >= thresholds.silverMin) {
    const span = Math.max(1, thresholds.goldMin - thresholds.silverMin);
    const remaining = thresholds.goldMin - spend;
    const percent = Math.min(100, Math.max(0, Math.round(((spend - thresholds.silverMin) / span) * 100)));
    return { current: 'Silver', next: 'Gold', remaining, percent };
  }
  const silverSpan = Math.max(1, thresholds.silverMin);
  const remaining = thresholds.silverMin - spend;
  const percent = Math.min(100, Math.max(0, Math.round((spend / silverSpan) * 100)));
  return { current: 'Bronze', next: 'Silver', remaining, percent };
}

export interface LoyaltyThresholdImpact {
  movedUp: number;
  movedDown: number;
  unchanged: number;
  total: number;
}

const TIER_RANK: Record<LoyaltyTier, number> = {
  Bronze: 0,
  Silver: 1,
  Gold: 2,
};

export function countLoyaltyThresholdImpact(
  spends: readonly number[],
  oldThresholds: LoyaltyThresholds,
  newThresholds: LoyaltyThresholds
): LoyaltyThresholdImpact {
  let movedUp = 0;
  let movedDown = 0;
  let unchanged = 0;

  for (const spend of spends) {
    const prevRank = TIER_RANK[tierFromSpend(spend, oldThresholds)];
    const nextRank = TIER_RANK[tierFromSpend(spend, newThresholds)];
    if (nextRank > prevRank) movedUp += 1;
    else if (nextRank < prevRank) movedDown += 1;
    else unchanged += 1;
  }

  return {
    movedUp,
    movedDown,
    unchanged,
    total: spends.length,
  };
}
