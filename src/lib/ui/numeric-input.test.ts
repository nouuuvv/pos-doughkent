import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMoneyDisplay,
  parseMoneyInput,
  parseNumberInput,
} from './numeric-input.ts';

describe('MoneyInput & NumberInput helpers', () => {
  it('replaces leading 0 when typing a digit and strips leading zeros', () => {
    assert.equal(parseMoneyInput('01'), 1);
    assert.equal(parseMoneyInput('00012'), 12);
    assert.equal(parseNumberInput('00012'), 12);
  });

  it('formats 10000 as "10.000" and parses pasted "Rp 10.000" to 10000', () => {
    assert.equal(formatMoneyDisplay(10000), '10.000');
    assert.equal(parseMoneyInput('Rp 10.000'), 10000);
  });

  it('allows empty string (returns null) and clamps to max', () => {
    assert.equal(parseMoneyInput(''), null);
    assert.equal(parseMoneyInput('999999', 500000), 500000);
  });

  it('clamps percentage 100.5 to 100', () => {
    assert.equal(parseNumberInput('100.5', { allowDecimals: true, min: 0, max: 100 }), 100);
    assert.equal(parseNumberInput('12.5', { allowDecimals: true, min: 0, max: 100 }), 12.5);
  });
});
