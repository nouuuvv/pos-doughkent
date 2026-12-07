import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReceiptText,
  isValidReceiptShareToken,
  normalizeWaPhone,
  type ReceiptTextOrder,
  type ReceiptTextStore,
} from './receipt-text.ts';

const baseStore: ReceiptTextStore = {
  storeName: 'Puri Donuts',
  address: 'Jl. Ahmad Yani No. 12, Banyuwangi',
  phone: '081234567890',
  timezone: 'Asia/Jakarta',
  footerMessage: 'Terima kasih telah berbelanja!\nSampai jumpa kembali.',
  showAddress: true,
  showPhone: true,
  showCustomerName: true,
};

const baseOrder: ReceiptTextOrder = {
  orderNumber: 'ORD-20261205-001',
  createdAt: '2026-12-05T04:33:00.000Z',
  items: [
    {
      name: 'Donat Coklat Kacang Almond Premium Super Panjang Sekali',
      quantity: 2,
      unitPrice: 12500,
      subtotal: 25000,
    },
    { name: 'Kopi Susu', quantity: 1, unitPrice: 18000, subtotal: 18000 },
  ],
  subtotal: 43000,
  discountAmount: 0,
  taxAmount: 0,
  total: 43000,
  paymentMethodLabel: 'QRIS',
  isCash: false,
};

describe('buildReceiptText', () => {
  it('keeps every line inside the monospace block <= 32 chars and formats Indonesian numbers', () => {
    const text = buildReceiptText({
      order: baseOrder,
      store: baseStore,
      customerFirstName: 'Siti',
      receiptUrl: 'https://pos.puridonuts.id/r/AbCdEfGhIjKlMnOpQrStUv',
    });

    assert.ok(text.includes('*Puri Donuts*'));
    assert.ok(text.includes('Terima kasih, Kak Siti!'));
    assert.ok(text.includes('5 Des 2026, 11.33 WIB'));
    assert.ok(text.includes('*Total: Rp 43.000*'));
    assert.ok(text.includes('Struk lengkap:\nhttps://pos.puridonuts.id/r/AbCdEfGhIjKlMnOpQrStUv'));
    assert.ok(!text.includes('Diskon'));
    assert.ok(!text.includes('PPN'));
    assert.ok(!text.includes('Tunai:'));

    const match = text.match(/```\n([\s\S]*?)\n```/);
    assert.ok(match, 'Monospace block missing');
    for (const line of match[1].split('\n')) {
      assert.ok(line.length <= 32, `Line exceeded 32 chars (${line.length}): "${line}"`);
    }
  });

  it('includes cash lines, discount, and PPN when > 0, and omits URL/customer/address when absent', () => {
    const text = buildReceiptText({
      order: {
        ...baseOrder,
        discountAmount: 3000,
        taxAmount: 4400,
        taxRate: 11,
        total: 44400,
        paymentMethodLabel: 'Tunai',
        isCash: true,
        cashReceived: 50000,
        changeAmount: 5600,
      },
      store: { ...baseStore, address: null, showPhone: false },
    });

    assert.ok(!text.includes('Terima kasih, Kak'));
    assert.ok(text.includes('Diskon'));
    assert.ok(text.includes('PPN (11%)'));
    assert.ok(text.includes('Tunai: Rp 50.000'));
    assert.ok(text.includes('Kembalian: Rp 5.600'));
    assert.ok(!text.includes('Struk lengkap:'));
    assert.ok(!text.includes('081234567890'));
  });

  it('validates 22-char base64url tokens and normalizes Indonesian WhatsApp phones', () => {
    assert.equal(isValidReceiptShareToken('AbCdEfGhIjKlMnOpQrSt_-'), true);
    assert.equal(isValidReceiptShareToken('too-short'), false);
    assert.equal(isValidReceiptShareToken('invalid/char+1234567890'), false);

    assert.equal(normalizeWaPhone('0812-3456-7890'), '6281234567890');
    assert.equal(normalizeWaPhone('+62 812 3456 7890'), '6281234567890');
    assert.equal(normalizeWaPhone(''), null);
  });
});
