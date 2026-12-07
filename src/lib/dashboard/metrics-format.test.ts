import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatSalesDelta, normalizePaymentShares } from './metrics-format.ts';

describe('Beranda delta & payment share helpers', () => {
  it('never shows -100% for an in-progress day with 0 sales', () => {
    const res = formatSalesDelta({ current: 0, previous: 500000, isPeriodComplete: false });
    assert.equal(res.showArrow, false);
    assert.equal(res.text, 'Belum ada penjualan hari ini');
    assert.ok(!res.text?.includes('-100%'));
  });

  it('shows delta when previous > 0 and period is complete or current > 0', () => {
    const up = formatSalesDelta({ current: 150000, previous: 100000, isPeriodComplete: false });
    assert.equal(up.showArrow, true);
    assert.equal(up.direction, 'up');
    assert.equal(up.text, '+50% vs periode sebelumnya');

    const downComplete = formatSalesDelta({ current: 0, previous: 100000, isPeriodComplete: true });
    assert.equal(downComplete.showArrow, true);
    assert.equal(downComplete.direction, 'down');
    assert.equal(downComplete.text, '-100% vs periode sebelumnya');
  });

  it('normalizes payment shares to sum to exactly 100%', () => {
    const shares = normalizePaymentShares([
      { key: 'TUNAI', label: 'Tunai', amount: 1 },
      { key: 'QRIS', label: 'QRIS', amount: 1 },
      { key: 'TRANSFER', label: 'Transfer', amount: 1 },
      { key: 'LAINNYA', label: 'Lainnya', amount: 0 },
    ]);
    assert.equal(shares.length, 3);
    assert.equal(
      shares.reduce((s, it) => s + it.percent, 0),
      100
    );
  });
});
