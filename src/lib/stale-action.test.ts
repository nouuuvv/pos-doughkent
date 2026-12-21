import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isStaleServerActionError } from './stale-action.ts';

describe('isStaleServerActionError', () => {
  it('detects Next.js UnrecognizedActionError messages', () => {
    assert.equal(
      isStaleServerActionError(
        new Error('Server Action "abc123" was not found on the server.')
      ),
      true
    );
    const err = new Error('Action missing');
    err.name = 'UnrecognizedActionError';
    assert.equal(isStaleServerActionError(err), true);
    assert.equal(
      isStaleServerActionError('UnrecognizedActionError: Server Action x was not found on the server'),
      true
    );
  });

  it('ignores unrelated errors', () => {
    assert.equal(isStaleServerActionError(new Error('Network error')), false);
    assert.equal(isStaleServerActionError(null), false);
    assert.equal(isStaleServerActionError(undefined), false);
    assert.equal(isStaleServerActionError({ message: 'Validation failed' }), false);
  });
});
