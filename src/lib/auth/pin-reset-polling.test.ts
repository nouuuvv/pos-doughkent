import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { collectNewResetRequests } from './pin-reset-polling.ts';
import type { PinResetRequestItem } from '../../app/actions/pin-reset.ts';

function makeReq(id: string, fullName: string): PinResetRequestItem {
  return {
    id,
    userId: `u-${id}`,
    fullName,
    username: fullName.toLowerCase(),
    phone: '081234567890',
    role: 'cashier',
    requestedAt: new Date().toISOString(),
  };
}

describe('collectNewResetRequests', () => {
  it('seeds seen IDs on initial poll without emitting toasts', () => {
    const seen = new Set<string>();
    const initial = [makeReq('r1', 'Hikam')];
    const fresh = collectNewResetRequests(seen, initial, true);
    assert.equal(fresh.length, 0);
    assert.ok(seen.has('r1'));
  });

  it('emits only newly arrived requests once and dedupes subsequent polls', () => {
    const seen = new Set<string>(['r1']);
    const poll1 = [makeReq('r2', 'Rina'), makeReq('r1', 'Hikam')];
    const fresh1 = collectNewResetRequests(seen, poll1, false);
    assert.deepEqual(
      fresh1.map((x) => x.id),
      ['r2']
    );

    const fresh2 = collectNewResetRequests(seen, poll1, false);
    assert.equal(fresh2.length, 0);
  });
});
