import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateBusinessProfilePayload,
  validateOperationalPreferencesPayload,
  validateReceiptConfigPayload,
} from './settings-validator.ts';

describe('Settings Validators Unit Tests', () => {
  describe('1. Business Profile Validator', () => {
    it('1.1 Menolak store_name kosong atau hanya spasi', () => {
      const res = validateBusinessProfilePayload({ store_name: '   ' });
      assert.equal(res.valid, false);
      assert.ok(res.fieldErrors.store_name);
    });

    it('1.2 Menerima store_name valid dan menormalisasi field opsional kosong menjadi null', () => {
      const res = validateBusinessProfilePayload({
        store_name: '  Puri Donuts  ',
        tagline: '   ',
        address: '',
        phone: null,
        whatsapp: '0812-3456-7890',
        email: 'halo@puridonuts.id',
        website: 'https://puridonuts.id',
        logo_url: '',
      });

      assert.equal(res.valid, true);
      assert.equal(res.sanitized.store_name, 'Puri Donuts');
      assert.equal(res.sanitized.tagline, null);
      assert.equal(res.sanitized.address, null);
      assert.equal(res.sanitized.phone, null);
      assert.equal(res.sanitized.whatsapp, '0812-3456-7890');
      assert.equal(res.sanitized.email, 'halo@puridonuts.id');
      assert.equal(res.sanitized.website, 'https://puridonuts.id');
      assert.equal(res.sanitized.logo_url, null);
    });

    it('1.3 Menolak format email, website, logo_url, dan telepon yang tidak valid', () => {
      const res = validateBusinessProfilePayload({
        store_name: 'Puri Donuts',
        email: 'bukan-email',
        website: 'puridonuts.id',
        logo_url: 'ftp://invalid.com/logo.png',
        phone: 'abc',
      });

      assert.equal(res.valid, false);
      assert.ok(res.fieldErrors.email);
      assert.ok(res.fieldErrors.website);
      assert.ok(res.fieldErrors.logo_url);
      assert.ok(res.fieldErrors.phone);
    });
  });

  describe('2. Operational Preferences Validator', () => {
    it('2.1 Menerima tarif pajak, simbol mata uang, dan zona waktu valid', () => {
      const res = validateOperationalPreferencesPayload({
        default_tax_rate: 11,
        currency_symbol: ' Rp ',
        timezone: 'Asia/Jakarta',
      });

      assert.equal(res.valid, true);
      assert.equal(res.sanitized.default_tax_rate, 11);
      assert.equal(res.sanitized.currency_symbol, 'Rp');
      assert.equal(res.sanitized.timezone, 'Asia/Jakarta');
    });

    it('2.2 Menolak tarif pajak di luar rentang 0-100 dan zona waktu tidak valid', () => {
      const res = validateOperationalPreferencesPayload({
        default_tax_rate: 120,
        currency_symbol: '',
        timezone: 'Mars/Olympus',
      });

      assert.equal(res.valid, false);
      assert.ok(res.fieldErrors.default_tax_rate);
      assert.ok(res.fieldErrors.currency_symbol);
      assert.ok(res.fieldErrors.timezone);
    });
  });

  describe('3. Receipt Config Validator', () => {
    it('3.1 Menerima konfigurasi struk valid', () => {
      const res = validateReceiptConfigPayload({
        show_logo: true,
        show_address: false,
        paper_size: '80mm',
        footer_message: 'Terima kasih!',
        footer_note: 'POS Puri Donuts',
      });

      assert.equal(res.valid, true);
      assert.equal(res.sanitized.paper_size, '80mm');
      assert.equal(res.sanitized.show_address, false);
    });

    it('3.2 Menolak ukuran kertas di luar 58mm/80mm', () => {
      const res = validateReceiptConfigPayload({
        paper_size: 'A4' as '58mm',
      });

      assert.equal(res.valid, false);
      assert.ok(res.fieldErrors.paper_size);
    });
  });
});

import { validateUsername, validatePaymentConfig } from './settings-validator.ts';

describe('validateUsername & validatePaymentConfig', () => {
  it('accepts valid lowercase username and null, rejects invalid', () => {
    assert.equal(validateUsername(null).valid, true);
    assert.equal(validateUsername('kasir.1_a').data, 'kasir.1_a');
    assert.equal(validateUsername('ab').valid, false);
    assert.equal(validateUsername('bad name!').valid, false);
  });

  it('accepts default payment_config shape and rejects missing method or bad account', () => {
    const ok = validatePaymentConfig({
      methods: {
        TUNAI: { enabled: true },
        QRIS: { enabled: true, qris_image_url: null, merchant_name: 'Puri Donuts' },
        TRANSFER: {
          enabled: true,
          accounts: [{ bank_name: 'BCA', account_number: '123456', account_holder: 'Puri' }],
        },
        LAINNYA: { enabled: false },
      },
    });
    assert.equal(ok.valid, true);
    assert.equal(validatePaymentConfig({ methods: { TUNAI: { enabled: true } } }).valid, false);
    assert.equal(
      validatePaymentConfig({
        methods: {
          TUNAI: { enabled: true },
          QRIS: { enabled: true, qris_image_url: null, merchant_name: null },
          TRANSFER: {
            enabled: true,
            accounts: [{ bank_name: '', account_number: '1', account_holder: 'A' }],
          },
          LAINNYA: { enabled: true },
        },
      }).valid,
      false
    );
  });
});
