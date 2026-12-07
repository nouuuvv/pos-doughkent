import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTargetDimensions,
  extractStoragePath,
  MAX_UPLOAD_BYTES,
  validateCompressedSize,
  validateImageFile,
} from './image-upload.ts';

describe('image-upload utilities', () => {
  it('validates allowed image MIME types', () => {
    assert.equal(validateImageFile({ type: 'image/jpeg' }).valid, true);
    assert.equal(validateImageFile({ type: 'image/png' }).valid, true);
    assert.equal(validateImageFile({ type: 'image/webp' }).valid, true);
    assert.equal(validateImageFile({ type: 'image/gif' }).valid, false);
    assert.equal(validateImageFile({ type: 'application/pdf' }).valid, false);
  });

  it('validates compressed file size against 2MB limit', () => {
    assert.equal(validateCompressedSize(MAX_UPLOAD_BYTES).valid, true);
    assert.equal(validateCompressedSize(MAX_UPLOAD_BYTES + 1).valid, false);
  });

  it('scales landscape and portrait dimensions without upscaling', () => {
    assert.deepEqual(computeTargetDimensions(4000, 3000, 1200), { width: 1200, height: 900 });
    assert.deepEqual(computeTargetDimensions(1500, 3000, 1200), { width: 600, height: 1200 });
    assert.deepEqual(computeTargetDimensions(800, 600, 1200), { width: 800, height: 600 });
  });

  it('extracts storage path from Supabase public URL', () => {
    const url =
      'https://izcwclyadvgyjupbusfz.supabase.co/storage/v1/object/public/product-images/products/abc-123.webp';
    assert.equal(extractStoragePath(url, 'product-images'), 'products/abc-123.webp');
    assert.equal(extractStoragePath(url, 'store-assets'), null);
    assert.equal(extractStoragePath('https://example.com/a.jpg', 'product-images'), null);
  });
});
