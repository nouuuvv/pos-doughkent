import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatPersonName, formatVoidNotificationBody } from './person-name.ts';

describe('formatPersonName & formatVoidNotificationBody', () => {
  it('uses full_name when valid and falls back to role label instead of email', () => {
    assert.equal(formatPersonName('Hikam Aprilio', 'cashier'), 'Hikam Aprilio');
    assert.equal(formatPersonName('admin@gmail.com', 'owner'), 'Owner');
    assert.equal(formatPersonName('', 'manager'), 'Manajer');
    assert.equal(formatPersonName(null, 'cashier'), 'Kasir');
  });

  it('formats void notification body with amount and reason', () => {
    assert.equal(formatVoidNotificationBody(15000, 'Uji coba'), 'Rp 15.000 - Uji coba');
    assert.equal(formatVoidNotificationBody(null, 'Salah input'), 'Salah input');
    assert.equal(
      formatVoidNotificationBody(null, null),
      'Periksa dan setujui atau tolak pembatalan.'
    );
  });
});
