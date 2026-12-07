import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateSafePin, PIN_LENGTH, pinPolicy } from './pin.ts';

describe('pinPolicy & generateSafePin', () => {
  it('accepts strong 6-digit PINs', () => {
    assert.equal(pinPolicy('482917').valid, true);
    assert.equal(pinPolicy('905134', 'kasir1').valid, true);
  });

  it('rejects wrong length, non-digits, repeated digits, sequences, and username digits', () => {
    assert.equal(pinPolicy('12345').valid, false);
    assert.equal(pinPolicy('12345a').valid, false);
    assert.equal(pinPolicy('000000').valid, false);
    assert.equal(pinPolicy('111111').valid, false);
    assert.equal(pinPolicy('123456').valid, false);
    assert.equal(pinPolicy('654321').valid, false);
    assert.equal(pinPolicy('234567').valid, false);
    assert.equal(pinPolicy('765432').valid, false);
    assert.equal(pinPolicy('482917', 'kasir482917').valid, false);
  });

  it('generateSafePin always produces a valid 6-digit PIN', () => {
    for (let i = 0; i < 20; i += 1) {
      const pin = generateSafePin('user123456');
      assert.equal(pin.length, PIN_LENGTH);
      assert.equal(pinPolicy(pin, 'user123456').valid, true);
    }
  });
});
