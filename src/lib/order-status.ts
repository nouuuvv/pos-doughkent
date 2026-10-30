import type { ProductionStatus } from '@/types';

/**
 * Strict state machine mapping each ProductionStatus to its only allowed next status.
 * PENDING → IN_PRODUCTION → READY → COMPLETED (Terminal)
 */
export const NEXT_PRODUCTION_STATUS: Record<ProductionStatus, ProductionStatus | null> = {
  PENDING: 'IN_PRODUCTION',
  IN_PRODUCTION: 'READY',
  READY: 'COMPLETED',
  COMPLETED: null,
};

/**
 * Descriptive action labels for UI buttons triggering the next transition.
 */
export const PRODUCTION_ACTION_LABELS: Record<ProductionStatus, string> = {
  PENDING: 'Start Production',
  IN_PRODUCTION: 'Mark Ready',
  READY: 'Complete Order',
  COMPLETED: 'Order Completed',
};

/**
 * Icons corresponding to each production action button.
 */
export const PRODUCTION_ACTION_ICONS: Record<ProductionStatus, string> = {
  PENDING: 'skillet',
  IN_PRODUCTION: 'shopping_bag',
  READY: 'task_alt',
  COMPLETED: 'done_all',
};

/**
 * Step configuration for the production timeline visualization.
 */
export interface ProductionTimelineStep {
  key: ProductionStatus;
  title: string;
  subtitle: string;
  icon: string;
}

export const PRODUCTION_TIMELINE_STEPS: ProductionTimelineStep[] = [
  {
    key: 'PENDING',
    title: 'Order Placed',
    subtitle: 'Queued for kitchen prep',
    icon: 'receipt_long',
  },
  {
    key: 'IN_PRODUCTION',
    title: 'In Production',
    subtitle: 'Frying, glazing & artisanal finishing',
    icon: 'skillet',
  },
  {
    key: 'READY',
    title: 'Ready for Pickup',
    subtitle: 'Boxed & waiting at counter',
    icon: 'shopping_bag',
  },
  {
    key: 'COMPLETED',
    title: 'Order Completed',
    subtitle: 'Order fulfilled & handed over',
    icon: 'task_alt',
  },
];

export const STATUS_SEQUENCE: ProductionStatus[] = [
  'PENDING',
  'IN_PRODUCTION',
  'READY',
  'COMPLETED',
];

/**
 * Validates whether transitioning from currentStatus to targetStatus is allowed.
 */
export function isValidStatusTransition(
  currentStatus: ProductionStatus,
  targetStatus: ProductionStatus
): boolean {
  return NEXT_PRODUCTION_STATUS[currentStatus] === targetStatus;
}
