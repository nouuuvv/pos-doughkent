import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { usernameCheckSchema } from './auth.ts';

describe('usernameCheckSchema', () => {
  it('accepts valid usernames and normalizes case/whitespace', () => {
    assert.equal(usernameCheckSchema.parse('  Hikam.Kasir_1 '), 'hikam.kasir_1');
    assert.equal(usernameCheckSchema.parse('abc'), 'abc');
  });

  it('rejects too short, too long, leading/trailing dot, and invalid chars', () => {
    assert.equal(usernameCheckSchema.safeParse('ab').success, false);
    assert.equal(usernameCheckSchema.safeParse('a'.repeat(21)).success, false);
    assert.equal(usernameCheckSchema.safeParse('.hikam').success, false);
    assert.equal(usernameCheckSchema.safeParse('hikam.').success, false);
    assert.equal(usernameCheckSchema.safeParse('hikam kasir').success, false);
  });
});
