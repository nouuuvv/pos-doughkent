import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  NOTIFICATION_TYPES,
  resolveNotificationLinkForRecipient,
  resolveRecipientIds,
  selectToastableNotifications,
  type CandidateRecipient,
} from './registry.ts';
import { DEFAULT_PERMISSION_MATRIX } from '../auth/permissions.ts';

describe('notifications registry & helpers', () => {
  it('every notification type has severity, audience, render, and no 6-digit PIN leaks', () => {
    for (const [key, def] of Object.entries(NOTIFICATION_TYPES)) {
      assert.ok(def.severity, `${key} missing severity`);
      assert.ok(def.audience, `${key} missing audience`);
      const out = def.render({ fullName: 'Hikam', username: 'hikam', pin: '123456' });
      assert.ok(out.title.length > 0, `${key} rendered empty title`);
      assert.doesNotMatch(out.title, /\b\d{6}\b/, `${key} title leaked 6-digit PIN`);
      if (out.body) {
        assert.doesNotMatch(out.body, /\b\d{6}\b/, `${key} body leaked 6-digit PIN`);
      }
      if (out.link) {
        assert.match(out.link, /^\/[A-Za-z0-9]/, `${key} link must be internal path`);
      }
    }
  });

  it('resolves recipients excluding actor, inactive users, and managers without permission', () => {
    const candidates: CandidateRecipient[] = [
      { id: 'owner-1', role: 'owner', is_active: true },
      { id: 'mgr-ok', role: 'manager', is_active: true, hasResetPinPermission: true },
      { id: 'mgr-no', role: 'manager', is_active: true, hasResetPinPermission: false },
      { id: 'mgr-inactive', role: 'manager', is_active: false, hasResetPinPermission: true },
      { id: 'cashier-1', role: 'cashier', is_active: true },
    ];

    const approvers = resolveRecipientIds(candidates, { kind: 'pin_approvers' }, 'owner-1');
    assert.deepEqual(approvers, ['mgr-ok']);

    const roleTargets = resolveRecipientIds(candidates, { kind: 'role', role: 'cashier' }, null);
    assert.deepEqual(roleTargets, ['cashier-1']);
  });

  it('suppresses toasts during checkout and dedupes by ID', () => {
    const toasted = new Set<string>();
    const items = [
      { id: 'n1', type: 'pin_reset_requested', read_at: null, resolved_at: null },
      { id: 'n2', type: 'pin_reset_dismissed', read_at: null, resolved_at: null }, // toast: false
      { id: 'n3', type: 'account_locked', read_at: '2026-12-05T00:00:00Z', resolved_at: null }, // read
    ];

    const suppressedRes = selectToastableNotifications(items, toasted, true);
    assert.equal(suppressedRes.toToast.length, 0);
    assert.deepEqual(
      suppressedRes.deferred.map((x) => x.id),
      ['n1']
    );

    const activeRes = selectToastableNotifications(items, toasted, false);
    assert.deepEqual(
      activeRes.toToast.map((x) => x.id),
      ['n1']
    );

    const secondPass = selectToastableNotifications(items, toasted, false);
    assert.equal(secondPass.toToast.length, 0);
  });

  it('drops notification links when recipient lacks access to the target route', () => {
    assert.equal(
      resolveNotificationLinkForRecipient('/settings?tab=tim', 'owner', DEFAULT_PERMISSION_MATRIX),
      '/settings?tab=tim'
    );
    assert.equal(
      resolveNotificationLinkForRecipient('/settings?tab=tim', 'cashier', DEFAULT_PERMISSION_MATRIX),
      null
    );
    assert.equal(
      resolveNotificationLinkForRecipient('/profile', 'cashier', DEFAULT_PERMISSION_MATRIX),
      '/profile'
    );
  });
});
