import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { voidOrderSchema } from './void-order.ts';
import { DEFAULT_PERMISSION_MATRIX, normalizePermissionsForRole } from '../auth/permissions.ts';
import { buildReceiptText } from '../receipt/receipt-text.ts';

describe('voidOrderSchema & permission dependency', () => {
  it('requires note only for LAINNYA and enforces 200-char limit', () => {
    assert.equal(voidOrderSchema.safeParse({ reason: 'SALAH_INPUT', note: '' }).success, true);
    assert.equal(voidOrderSchema.safeParse({ reason: 'LAINNYA', note: '' }).success, false);
    assert.equal(
      voidOrderSchema.safeParse({ reason: 'LAINNYA', note: 'Double input oleh kasir' }).success,
      true
    );
    assert.equal(
      voidOrderSchema.safeParse({ reason: 'SALAH_INPUT', note: 'a'.repeat(201) }).success,
      false
    );
  });

  it('turns off orders.void when menu.orders is turned off', () => {
    const normalized = normalizePermissionsForRole({
      ...DEFAULT_PERMISSION_MATRIX.manager,
      'menu.orders': false,
      'orders.void': true,
    });
    assert.equal(normalized['orders.void'], false);
  });

  it('renders DIBATALKAN header in receipt text for voided orders', () => {
    const text = buildReceiptText({
      order: {
        orderNumber: 'ORD-VOID-1',
        createdAt: '2026-12-05T04:33:00.000Z',
        items: [{ name: 'Donat', quantity: 1, unitPrice: 10000, subtotal: 10000 }],
        subtotal: 10000,
        discountAmount: 0,
        taxAmount: 0,
        total: 10000,
        paymentMethodLabel: 'Tunai',
        isVoid: true,
      },
      store: { storeName: 'Puri Donuts' },
    });
    assert.ok(text.startsWith('*DIBATALKAN*'));
  });
});
