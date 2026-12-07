import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isKeyboardOpenFromViewport } from './use-keyboard-open.ts';

describe('isKeyboardOpenFromViewport', () => {
  it('detects on-screen keyboard when visualViewport shrinks by more than threshold', () => {
    assert.equal(isKeyboardOpenFromViewport(844, 844), false);
    assert.equal(isKeyboardOpenFromViewport(844, 750), false);
    assert.equal(isKeyboardOpenFromViewport(844, 520), true);
  });
});
