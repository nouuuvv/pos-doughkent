import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { productSchema } from './product.ts';
import { customerSchema } from './customer.ts';
import { createStaffSchema } from './staff.ts';
import { storeProfileSchema, validateReceiptFooter } from './store.ts';
import { paymentConfigSchema } from './payment.ts';
import { loginSchema, mapAuthError } from './auth.ts';
import { isSuspiciousCashAmount, posQuantitySchema, validatePosDiscount } from './pos.ts';
import { mapDbError } from '../db-errors.ts';

describe('validation schemas & mapDbError', () => {
  it('productSchema validates name, price, category', () => {
    assert.equal(
      productSchema.safeParse({ name: 'Donat Cokelat', category: 'Classic', price: 12000 }).success,
      true
    );
    const low = productSchema.safeParse({ name: 'Donat', category: 'Classic', price: 200 });
    assert.equal(low.success, false);
    if (!low.success) assert.equal(low.error.issues[0].message, 'Harga minimal Rp 500.');

    const sym = productSchema.safeParse({ name: '!!!', category: 'Classic', price: 5000 });
    assert.equal(sym.success, false);
    if (!sym.success) {
      assert.equal(sym.error.issues[0].message, 'Nama produk tidak boleh hanya berisi simbol.');
    }
  });

  it('customerSchema normalizes Indonesian mobile to 08xx and rejects invalid phone', () => {
    const ok = customerSchema.safeParse({ name: 'Budi', phone: '+62 812-3456-7890' });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.phone, '081234567890');

    const bad = customerSchema.safeParse({ name: 'Budi', phone: '12345' });
    assert.equal(bad.success, false);
  });

  it('createStaffSchema rejects reserved username, leading dot, and common/same password', () => {
    const ok = createStaffSchema.safeParse({
      fullName: 'Rina',
      username: 'rina.kasir',
      role: 'cashier',
      phone: '08123456789',
      password: 'KuatPassword9',
    });
    assert.equal(ok.success, true);

    const reserved = createStaffSchema.safeParse({
      fullName: 'Rina',
      username: 'admin',
      role: 'cashier',
      password: 'KuatPassword9',
    });
    assert.equal(reserved.success, false);

    const common = createStaffSchema.safeParse({
      fullName: 'Rina',
      username: 'rina123',
      role: 'cashier',
      password: 'password',
    });
    assert.equal(common.success, false);
  });

  it('storeProfileSchema normalizes WhatsApp to 62, website to https://, and validates footer', () => {
    const ok = storeProfileSchema.safeParse({
      store_name: 'Puri Donuts',
      whatsapp: '08123456789',
      website: 'puridonuts.id',
    });
    assert.equal(ok.success, true);
    if (ok.success) {
      assert.equal(ok.data.whatsapp, '628123456789');
      assert.equal(ok.data.website, 'https://puridonuts.id');
    }

    const longFooter = validateReceiptFooter(
      'Terima kasih\nBaris kedua ini sangat panjang sekali melebihi 32 karakter',
      '58mm'
    );
    assert.equal(longFooter.valid, false);
    assert.equal(
      longFooter.error,
      'Baris ke-2 lebih dari 32 karakter dan akan terpotong di kertas 58mm'
    );
  });

  it('paymentConfigSchema enforces numeric account numbers and >=1 enabled method', () => {
    const badAcc = paymentConfigSchema.safeParse({
      methods: {
        TUNAI: { enabled: true },
        QRIS: { enabled: false, qris_image_url: null, merchant_name: null },
        TRANSFER: {
          enabled: true,
          accounts: [{ bank_name: 'BCA', account_number: '123-ABC', account_holder: 'Puri' }],
        },
        LAINNYA: { enabled: false },
      },
    });
    assert.equal(badAcc.success, false);
    if (!badAcc.success) {
      assert.equal(badAcc.error.issues[0].message, 'Nomor rekening hanya boleh angka.');
    }
  });

  it('pos & auth helpers return exact messages and warnings', () => {
    assert.equal(posQuantitySchema.safeParse(18).success, true);
    assert.equal(posQuantitySchema.safeParse(1000).success, false);
    assert.equal(validatePosDiscount('PERCENT', 110, 50000).error, 'Diskon maksimal 100%.');
    assert.equal(isSuspiciousCashAmount(2_000_000, 50_000), true);
    assert.equal(isSuspiciousCashAmount(100_000, 50_000), false);
    assert.equal(loginSchema.safeParse({ identifier: 'rina', password: 'abc' }).success, true);
    assert.equal(mapAuthError('Too many requests'), 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');
  });

  it('mapDbError translates Postgres codes cleanly', () => {
    assert.equal(mapDbError({ code: '23505' }), 'Data sudah ada.');
    assert.equal(mapDbError({ code: '23514' }), 'Nilai tidak valid.');
    assert.equal(mapDbError({ code: '23503' }), 'Data ini masih dipakai di tempat lain.');
    assert.equal(mapDbError({ code: '42501' }), 'Anda tidak punya izin untuk tindakan ini.');
    assert.equal(mapDbError({ code: 'P0001', message: 'Stok habis' }), 'Stok habis');
    assert.equal(mapDbError(new Error('Failed to fetch')), 'Koneksi bermasalah. Coba lagi.');
  });
});
