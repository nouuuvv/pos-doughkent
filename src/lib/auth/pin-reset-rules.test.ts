import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canResolveResetRequest,
  isRecentPinSession,
  isRequestExpired,
} from './pin-reset-rules.ts';

describe('pin-reset-rules', () => {
  it('checks 24-hour expiry accurately', () => {
    const now = Date.parse('2026-12-05T12:00:00Z');
    assert.equal(isRequestExpired('2026-12-05T01:00:00Z', now), false);
    assert.equal(isRequestExpired('2026-12-04T11:59:00Z', now), true);
  });

  it('checks 10-minute recent PIN session window', () => {
    const now = Date.parse('2026-12-05T12:00:00Z');
    assert.equal(isRecentPinSession('2026-12-05T11:52:00Z', now), true);
    assert.equal(isRecentPinSession('2026-12-05T11:45:00Z', now), false);
    assert.equal(isRecentPinSession(null, now), false);
  });

  it('enforces owner/manager resolution scope and self-approval block', () => {
    assert.equal(
      canResolveResetRequest({
        actorRole: 'owner',
        actorId: 'o1',
        targetRole: 'owner',
        targetId: 'o1',
        hasResetPermission: true,
      }),
      false
    );
    assert.equal(
      canResolveResetRequest({
        actorRole: 'manager',
        actorId: 'm1',
        targetRole: 'cashier',
        targetId: 'c1',
        hasResetPermission: true,
      }),
      true
    );
    assert.equal(
      canResolveResetRequest({
        actorRole: 'manager',
        actorId: 'm1',
        targetRole: 'manager',
        targetId: 'm2',
        hasResetPermission: true,
      }),
      false
    );
    assert.equal(
      canResolveResetRequest({
        actorRole: 'manager',
        actorId: 'm1',
        targetRole: 'owner',
        targetId: 'o1',
        hasResetPermission: true,
      }),
      false
    );
  });
});
