import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createIdleTimer } from './idle-timer.ts';

describe('createIdleTimer', () => {
  it('fires after timeoutMs when idle, resets on activity, and respects pause', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let fired = 0;
    const ctrl = createIdleTimer({
      timeoutMs: 120_000,
      onTimeout: () => {
        fired += 1;
      },
    });

    ctrl.start();
    t.mock.timers.tick(60_000);
    assert.equal(fired, 0);

    // Activity resets the countdown
    ctrl.activity();
    t.mock.timers.tick(60_000);
    assert.equal(fired, 0);

    // Pausing (e.g. payment dialog open) prevents firing
    ctrl.setPaused(true);
    t.mock.timers.tick(200_000);
    assert.equal(fired, 0);

    // Resuming re-arms the full timeout
    ctrl.setPaused(false);
    t.mock.timers.tick(119_000);
    assert.equal(fired, 0);
    t.mock.timers.tick(1_000);
    assert.equal(fired, 1);

    ctrl.stop();
  });
});
