import type { PinResetRequestItem } from '@/app/actions/pin-reset';

/**
 * Pure helper for polling/dedupe of new PIN reset request notifications.
 * Returns only requests whose IDs have not been seen yet, and updates `seenIds`.
 * On the initial poll (`isInitial = true`), seeds `seenIds` without emitting toasts.
 */
export function collectNewResetRequests(
  seenIds: Set<string>,
  current: PinResetRequestItem[],
  isInitial: boolean
): PinResetRequestItem[] {
  const fresh: PinResetRequestItem[] = [];
  for (const item of current) {
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      if (!isInitial) {
        fresh.push(item);
      }
    }
  }
  return fresh;
}
