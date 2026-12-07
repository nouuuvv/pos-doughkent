import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateProductionRecap,
  buildMapsUrl,
  buildProductionRecapText,
  getCapacityTone,
} from './recap.ts';
import type { Order } from '../../types/index.ts';

function makeOrder(overrides: Partial<Order>): Order {
  return {
    id: 'ord-1',
    orderNumber: '#PO-1',
    customerName: 'Siti',
    itemsSummary: 'Donat Cokelat x10',
    items: [
      {
        id: 'it-1',
        productId: 'prod-1',
        productName: 'Donat Cokelat',
        quantity: 10,
        unitPrice: 10000,
        totalPrice: 100000,
        itemType: 'PRODUCT',
      },
      {
        id: 'it-fee',
        productId: '',
        productName: 'Ongkos Kirim',
        quantity: 1,
        unitPrice: 15000,
        totalPrice: 15000,
        itemType: 'DELIVERY_FEE',
      },
    ],
    totalAmount: 115000,
    totalAmountFormatted: 'Rp 115.000',
    paymentStatus: 'UNPAID',
    createdAt: '2026-12-06T01:00:00.000Z',
    fulfillmentType: 'PREORDER',
    handoverType: 'ANTAR',
    scheduledAt: '2026-12-20T02:00:00.000Z', // 2026-12-20 09:00 WIB
    fulfillmentStatus: 'BARU',
    ...overrides,
  };
}

describe('Pre-Order recap, capacity, and Maps helpers', () => {
  it('aggregates PRODUCT items for BARU/DIPRODUKSI preorders and excludes VOID & DELIVERY_FEE', () => {
    const orders: Order[] = [
      makeOrder({ id: 'o1', fulfillmentStatus: 'BARU' }),
      makeOrder({ id: 'o2', fulfillmentStatus: 'DIPRODUKSI' }),
      makeOrder({ id: 'o3', paymentStatus: 'VOID', fulfillmentStatus: 'BARU' }),
      makeOrder({ id: 'o4', fulfillmentStatus: 'SIAP' }),
      makeOrder({ id: 'o5', fulfillmentType: 'LANGSUNG', fulfillmentStatus: 'BARU' }),
    ];

    const res = aggregateProductionRecap(orders, '2026-12-20');
    assert.equal(res.totalPcs, 20);
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].productName, 'Donat Cokelat');
    assert.equal(res.items[0].totalQuantity, 20);
    assert.deepEqual(res.baruOrderIds, ['o1']);
  });

  it('computes capacity bar thresholds (>90% warning, >100% danger)', () => {
    assert.equal(getCapacityTone(100, 0), 'normal');
    assert.equal(getCapacityTone(180, 200), 'normal');
    assert.equal(getCapacityTone(181, 200), 'warning');
    assert.equal(getCapacityTone(200, 200), 'warning');
    assert.equal(getCapacityTone(201, 200), 'danger');
  });

  it('builds Google Maps URL from delivery_map_url or encoded address', () => {
    assert.equal(
      buildMapsUrl('https://maps.app.goo.gl/abc', 'Jl. Melati'),
      'https://maps.app.goo.gl/abc'
    );
    assert.equal(
      buildMapsUrl(null, 'Jl. Melati No. 12'),
      'https://www.google.com/maps/search/?api=1&query=Jl.%20Melati%20No.%2012'
    );
    assert.equal(buildMapsUrl(null, ''), null);
  });

  it('formats WhatsApp production recap plain text', () => {
    const text = buildProductionRecapText(
      'Sabtu, 20 Des',
      [{ productId: 'p1', productName: 'Classic', totalQuantity: 60, orders: [] }],
      60
    );
    assert.ok(text.includes('Rekap produksi Sabtu, 20 Des (Total 60 pcs):'));
    assert.ok(text.includes('- 60x Classic'));
  });
});
