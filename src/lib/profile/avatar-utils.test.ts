import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isOwnedAvatarUrl, validateAvatarFile } from './avatar-utils.ts';

describe('avatar utils', () => {
  it('validates allowed mime types and 1MB size limit', () => {
    assert.deepEqual(validateAvatarFile({ type: 'image/webp', size: 200_000 }), { valid: true });
    assert.deepEqual(validateAvatarFile({ type: 'image/png', size: 1_048_576 }), { valid: true });
    assert.equal(validateAvatarFile({ type: 'image/gif', size: 100_000 }).valid, false);
    assert.equal(validateAvatarFile({ type: 'image/jpeg', size: 2_000_000 }).valid, false);
  });

  it('enforces avatar path ownership by user id', () => {
    const uid = 'user-123';
    assert.equal(
      isOwnedAvatarUrl(
        'https://proj.supabase.co/storage/v1/object/public/avatars/user-123/avatar-1.webp',
        uid
      ),
      true
    );
    assert.equal(
      isOwnedAvatarUrl(
        'https://proj.supabase.co/storage/v1/object/public/avatars/other-user/avatar-1.webp',
        uid
      ),
      false
    );
    assert.equal(isOwnedAvatarUrl('https://evil.example.com/a.webp', uid), false);
  });
});
