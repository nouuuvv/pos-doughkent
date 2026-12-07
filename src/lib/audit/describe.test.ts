import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_ACTIONS,
  describeAuditEntry,
  formatAuditTimeWib,
  getAuditCategory,
} from './describe.ts';
import type { AuditLogEntry } from '../../types/settings.ts';

function makeEntry(overrides: Partial<AuditLogEntry>): AuditLogEntry {
  return {
    id: 'audit-1',
    actor_id: 'actor-1',
    actor_name: 'Owner',
    action: AUDIT_ACTIONS.PIN_SET,
    target_type: 'pin',
    target_id: 'target-1',
    details: {},
    created_at: '2026-12-05T04:00:00.000Z',
    ...overrides,
  };
}

describe('describeAuditEntry', () => {
  it('maps every centralized AUDIT_ACTIONS key without falling back', () => {
    for (const action of Object.values(AUDIT_ACTIONS)) {
      const sentence = describeAuditEntry(
        makeEntry({
          action,
          actor_name: 'Budi',
          details: { full_name: 'hikam aprilio', role: 'cashier', changed: ['pos.discount'] },
        })
      );
      assert.ok(sentence.length > 0, `Empty sentence for ${action}`);
      assert.ok(
        !sentence.includes('melakukan perubahan'),
        `Action "${action}" fell back to generic message: "${sentence}"`
      );
      assert.ok(!sentence.includes(action), `Raw action key leaked for "${action}": "${sentence}"`);
    }
  });

  it('distinguishes self pin_set vs owner pin_set', () => {
    const selfMsg = describeAuditEntry(
      makeEntry({
        action: AUDIT_ACTIONS.PIN_SET,
        actor_id: 'u1',
        target_id: 'u1',
        actor_name: 'hikam aprilio',
      })
    );
    assert.equal(selfMsg, 'hikam aprilio mengganti PIN-nya');

    const ownerMsg = describeAuditEntry(
      makeEntry({
        action: AUDIT_ACTIONS.PIN_SET,
        actor_id: 'owner-1',
        target_id: 'u1',
        actor_name: 'Owner',
        details: { full_name: 'hikam aprilio' },
      })
    );
    assert.equal(ownerMsg, 'Owner menetapkan PIN untuk hikam aprilio');
  });

  it('never leaks unknown action keys', () => {
    const msg = describeAuditEntry(
      makeEntry({ action: 'some_secret_internal_key', actor_name: 'Admin' })
    );
    assert.equal(msg, 'Admin melakukan perubahan');
    assert.ok(!msg.includes('some_secret_internal_key'));
  });

  it('categorizes PIN actions under pin and formats WIB time', () => {
    assert.equal(getAuditCategory({ action: 'pin_reset_requested', target_type: 'pin' }), 'pin');
    const formatted = formatAuditTimeWib('2026-12-05T04:00:00.000Z');
    assert.match(formatted, /05\/12\/2026 11:00 WIB/);
  });
});
