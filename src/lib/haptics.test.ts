import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HAPTIC_PATTERNS, HAPTIC_STORAGE_KEY, triggerHaptic } from './haptics.ts';

describe('haptics helper', () => {
  it('triggers vibrate with expected patterns when supported and enabled', () => {
    const calls: (number | number[])[] = [];
    const vibrate = (p: number | number[]) => {
      calls.push(p);
      return true;
    };
    const storage = { getItem: () => 'true' };

    assert.equal(triggerHaptic('tap', { vibrate, prefersReducedMotion: false, storage }), true);
    assert.equal(triggerHaptic('success', { vibrate, prefersReducedMotion: false, storage }), true);
    assert.equal(triggerHaptic('error', { vibrate, prefersReducedMotion: false, storage }), true);
    assert.deepEqual(calls, [HAPTIC_PATTERNS.tap, HAPTIC_PATTERNS.success, HAPTIC_PATTERNS.error]);
  });

  it('no-ops when preference is off, reduced motion is on, or vibrate is missing', () => {
    const calls: (number | number[])[] = [];
    const vibrate = (p: number | number[]) => {
      calls.push(p);
      return true;
    };

    assert.equal(
      triggerHaptic('tap', {
        vibrate,
        prefersReducedMotion: false,
        storage: { getItem: (k) => (k === HAPTIC_STORAGE_KEY ? 'false' : null) },
      }),
      false
    );
    assert.equal(
      triggerHaptic('tap', { vibrate, prefersReducedMotion: true, storage: { getItem: () => 'true' } }),
      false
    );
    assert.equal(
      triggerHaptic('tap', { vibrate: undefined, prefersReducedMotion: false, storage: { getItem: () => 'true' } }),
      false
    );
    assert.equal(calls.length, 0);
  });
});
