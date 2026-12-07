import type { UserRole } from '@/types/database.types';

export const RESET_REQUEST_EXPIRY_MS = 24 * 60 * 60 * 1000;
export const RECENT_PIN_SESSION_MS = 10 * 60 * 1000;

export function isRequestExpired(requestedAtIso: string, nowMs = Date.now()): boolean {
  const ts = new Date(requestedAtIso).getTime();
  if (Number.isNaN(ts)) return true;
  return nowMs - ts > RESET_REQUEST_EXPIRY_MS;
}

export function isRecentPinSession(lastSignInAtIso: string | null | undefined, nowMs = Date.now()): boolean {
  if (!lastSignInAtIso) return false;
  const ts = new Date(lastSignInAtIso).getTime();
  if (Number.isNaN(ts)) return false;
  return nowMs - ts <= RECENT_PIN_SESSION_MS;
}

export function canResolveResetRequest(params: {
  actorRole: UserRole;
  actorId: string;
  targetRole: UserRole;
  targetId: string;
  hasResetPermission: boolean;
}): boolean {
  if (params.actorId === params.targetId) return false;
  if (params.actorRole === 'owner') return true;
  if (params.actorRole === 'manager' && params.hasResetPermission) {
    return params.targetRole === 'cashier';
  }
  return false;
}
