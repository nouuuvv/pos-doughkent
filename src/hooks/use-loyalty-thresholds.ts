'use client';

import { useStoreSettings } from '@/context/store-settings-context';
import { DEFAULT_LOYALTY_THRESHOLDS } from '@/lib/loyalty';
import type { LoyaltyThresholds } from '@/types/settings';

export function useLoyaltyThresholds(): LoyaltyThresholds {
  const settings = useStoreSettings();
  if (!settings) return DEFAULT_LOYALTY_THRESHOLDS;
  return {
    silverMin: settings.loyalty_silver_min ?? DEFAULT_LOYALTY_THRESHOLDS.silverMin,
    goldMin: settings.loyalty_gold_min ?? DEFAULT_LOYALTY_THRESHOLDS.goldMin,
  };
}
