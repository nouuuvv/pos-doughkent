import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RECEIPT_CONFIG,
  normalizeReceiptConfig,
  mapDatabaseStoreSettings,
} from './settings-service.ts';
import type { Database } from '../../types/database.types.ts';
import type {
  UpdateBusinessProfilePayload,
  UpdateOperationalPreferencesPayload,
  UpdateReceiptConfigPayload,
} from '../../types/settings.ts';

type StoreSettingsRow = Database['public']['Tables']['store_settings']['Row'];

describe('Settings Service Layer Unit Tests', () => {
  describe('1. normalizeReceiptConfig', () => {
    it('1.1 Mengembalikan DEFAULT_RECEIPT_CONFIG jika input null atau bukan objek', () => {
      const resNull = normalizeReceiptConfig(null);
      assert.deepEqual(resNull, DEFAULT_RECEIPT_CONFIG);

      const resString = normalizeReceiptConfig('invalid-string');
      assert.deepEqual(resString, DEFAULT_RECEIPT_CONFIG);

      const resArray = normalizeReceiptConfig([1, 2, 3]);
      assert.deepEqual(resArray, DEFAULT_RECEIPT_CONFIG);
    });

    it('1.2 Mempertahankan nilai boolean dan string yang valid', () => {
      const input = {
        show_logo: false,
        show_address: true,
        show_phone: false,
        show_cashier_name: true,
        show_customer_name: false,
        footer_message: 'Pesan kustom terima kasih',
        footer_note: 'Kasir Puri #02',
        paper_size: '80mm',
      };

      const result = normalizeReceiptConfig(input);
      assert.equal(result.show_logo, false);
      assert.equal(result.show_address, true);
      assert.equal(result.show_phone, false);
      assert.equal(result.show_cashier_name, true);
      assert.equal(result.show_customer_name, false);
      assert.equal(result.footer_message, 'Pesan kustom terima kasih');
      assert.equal(result.footer_note, 'Kasir Puri #02');
      assert.equal(result.paper_size, '80mm');
    });

    it('1.3 Mengisi fallback jika sebagian properti hilang atau tidak valid', () => {
      const partialInput = {
        show_logo: false,
        footer_message: 'Hanya pesan baru',
        paper_size: 'ukuran-aneh', // harus fallback ke '58mm'
      };

      const result = normalizeReceiptConfig(partialInput);
      assert.equal(result.show_logo, false);
      assert.equal(result.show_address, DEFAULT_RECEIPT_CONFIG.show_address);
      assert.equal(result.footer_message, 'Hanya pesan baru');
      assert.equal(result.footer_note, DEFAULT_RECEIPT_CONFIG.footer_note);
      assert.equal(result.paper_size, '58mm');
    });
  });

  describe('2. mapDatabaseStoreSettings', () => {
    it('2.1 Memetakan row database ke StoreSettings interface secara presisi dengan data lengkap', () => {
      const row: StoreSettingsRow = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        singleton_guard: true,
        store_name: 'Puri Donuts Artisan',
        tagline: 'Freshly Baked Daily',
        logo_url: 'https://example.com/logo.png',
        address: 'Jl. Senopati No. 8, Jakarta',
        phone: '021-5551234',
        whatsapp: '081234567890',
        email: 'info@puridonuts.com',
        website: 'https://puridonuts.com',
        loyalty_silver_min: 500000,
        loyalty_gold_min: 2000000,
        tax_enabled: false,
        receipt_config: {
          show_logo: true,
          show_address: true,
          show_phone: true,
          show_cashier_name: true,
          show_customer_name: true,
          footer_message: 'Sampai jumpa kembali!',
          footer_note: 'Puri Donuts POS',
          paper_size: '58mm',
        },
        default_tax_rate: 11,
        currency_symbol: 'Rp',
        timezone: 'Asia/Jakarta',
        created_at: '2026-11-25T00:00:00.000Z',
        updated_at: '2026-11-25T00:00:00.000Z',
      };

      const mapped = mapDatabaseStoreSettings(row);
      assert.equal(mapped.id, row.id);
      assert.equal(mapped.singleton_guard, true);
      assert.equal(mapped.store_name, 'Puri Donuts Artisan');
      assert.equal(mapped.tagline, 'Freshly Baked Daily');
      assert.equal(mapped.logo_url, 'https://example.com/logo.png');
      assert.equal(mapped.address, 'Jl. Senopati No. 8, Jakarta');
      assert.equal(mapped.phone, '021-5551234');
      assert.equal(mapped.whatsapp, '081234567890');
      assert.equal(mapped.email, 'info@puridonuts.com');
      assert.equal(mapped.website, 'https://puridonuts.com');
      assert.equal(mapped.default_tax_rate, 11);
      assert.equal(mapped.currency_symbol, 'Rp');
      assert.equal(mapped.receipt_config.paper_size, '58mm');
      assert.equal(mapped.receipt_config.footer_message, 'Sampai jumpa kembali!');
    });

    it('2.2 Menangani business profile nullable tanpa fallback ke data fiktif', () => {
      const row: StoreSettingsRow = {
        id: 'abc-123',
        singleton_guard: true,
        store_name: 'Puri Donuts',
        tagline: 'Artisanal Handcrafted Bakery',
        logo_url: null,
        address: null,
        phone: null,
        whatsapp: null,
        email: null,
        website: null,
        receipt_config: null,
        default_tax_rate: 0,
        currency_symbol: '',
        loyalty_silver_min: 500000,
        loyalty_gold_min: 2000000,
        tax_enabled: false,
        timezone: '',
        created_at: '2026-11-25T00:00:00.000Z',
        updated_at: '2026-11-25T00:00:00.000Z',
      };

      const mapped = mapDatabaseStoreSettings(row);
      assert.equal(mapped.store_name, 'Puri Donuts');
      assert.equal(mapped.tagline, 'Artisanal Handcrafted Bakery');
      assert.equal(mapped.logo_url, null);
      assert.equal(mapped.address, null);
      assert.equal(mapped.phone, null);
      assert.equal(mapped.whatsapp, null);
      assert.equal(mapped.email, null);
      assert.equal(mapped.website, null);
      assert.equal(mapped.default_tax_rate, 0);
      assert.equal(mapped.currency_symbol, 'Rp'); // default fallback
      assert.equal(mapped.timezone, 'Asia/Jakarta'); // default fallback
      assert.deepEqual(mapped.receipt_config, DEFAULT_RECEIPT_CONFIG);
    });
  });

  describe('3. Update Payload Type & Value Consistency', () => {
    it('3.1 Mendukung update partial business profile dengan nullable fields', () => {
      const payload: UpdateBusinessProfilePayload = {
        address: null,
        phone: '08123456789',
        tagline: null,
      };

      assert.equal(payload.address, null);
      assert.equal(payload.phone, '08123456789');
      assert.equal(payload.tagline, null);
    });

    it('3.2 Mendukung update partial operational preferences', () => {
      const payload: UpdateOperationalPreferencesPayload = {
        default_tax_rate: 10,
        currency_symbol: 'Rp',
      };

      assert.equal(payload.default_tax_rate, 10);
      assert.equal(payload.currency_symbol, 'Rp');
    });

    it('3.3 Mendukung update partial receipt config', () => {
      const payload: UpdateReceiptConfigPayload = {
        show_logo: false,
        paper_size: '80mm',
      };

      assert.equal(payload.show_logo, false);
      assert.equal(payload.paper_size, '80mm');
    });
  });
});

describe('tax_enabled round-trip', () => {
  it('maps tax_enabled true and false from database row', () => {
    const baseRow = {
      id: 'tax-test',
      singleton_guard: true,
      store_name: 'Puri Donuts',
      tagline: null,
      logo_url: null,
      address: null,
      phone: null,
      whatsapp: null,
      email: null,
      website: null,
      receipt_config: null,
      default_tax_rate: 11,
      currency_symbol: 'Rp',
      timezone: 'Asia/Jakarta',
      loyalty_silver_min: 500000,
      loyalty_gold_min: 2000000,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const enabled = mapDatabaseStoreSettings({ ...baseRow, tax_enabled: true });
    assert.equal(enabled.tax_enabled, true);
    assert.equal(enabled.default_tax_rate, 11);

    const disabled = mapDatabaseStoreSettings({ ...baseRow, tax_enabled: false });
    assert.equal(disabled.tax_enabled, false);
  });
});
