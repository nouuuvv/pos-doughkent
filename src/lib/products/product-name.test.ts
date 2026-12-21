import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DUPLICATE_PRODUCT_NAME_MESSAGE,
  compareProductsNatural,
  findDuplicateProduct,
  isProductNameUniqueViolation,
  normalizeProductName,
} from './product-name.ts';

describe('product name normalization & uniqueness', () => {
  it('trims and collapses whitespace', () => {
    assert.equal(normalizeProductName('  Box   Doughkent  isi  12  '), 'Box Doughkent isi 12');
  });

  it('detects duplicates case/space-insensitively and allows edit-self', () => {
    const list = [
      { id: '1', name: 'Box Doughkent isi 6' },
      { id: '2', name: 'Box Doughkent isi 12' },
    ];
    assert.equal(findDuplicateProduct(list, '  box   doughkent isi 6 ')?.id, '1');
    assert.equal(findDuplicateProduct(list, 'Box Doughkent isi 6', '1'), undefined);
    assert.equal(findDuplicateProduct(list, 'Box Doughkent isi 12', '1')?.id, '2');
  });

  it('sorts by category then natural name (isi 6 before isi 12)', () => {
    const items = [
      { category: 'Donat', name: 'Box Doughkent isi 12' },
      { category: 'Donat', name: 'Box Doughkent isi 6' },
      { category: 'Box', name: 'Box Mini' },
    ];
    items.sort(compareProductsNatural);
    assert.deepEqual(
      items.map((i) => i.name),
      ['Box Mini', 'Box Doughkent isi 6', 'Box Doughkent isi 12']
    );
  });

  it('maps Postgres 23505 products_name_unique error', () => {
    assert.equal(
      isProductNameUniqueViolation({
        code: '23505',
        message: 'duplicate key value violates unique constraint "products_name_unique"',
      }),
      true
    );
    assert.equal(isProductNameUniqueViolation({ code: '23505', message: 'products_sku_key' }), false);
    assert.ok(DUPLICATE_PRODUCT_NAME_MESSAGE.includes('Box Doughkent isi 12'));
  });
});
