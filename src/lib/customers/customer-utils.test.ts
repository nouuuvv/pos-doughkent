import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOYALTY_THRESHOLDS, getLoyaltyView, getNextTierProgress } from '../loyalty.ts';
import { formatRelativeDateId } from '../format/relative-time.ts';
import { buildCsvWithBom, buildPhoneSearchVariants, escapeCsvCell } from './customer-utils.ts';

describe('loyalty progress', () => {
  it('pins tier thresholds and computes progress accurately', () => {
    assert.deepEqual(DEFAULT_LOYALTY_THRESHOLDS, {
      silverMin: 500_000,
      goldMin: 2_000_000,
    });

    assert.deepEqual(getNextTierProgress(0), {
      current: 'Bronze',
      next: 'Silver',
      remaining: 500_000,
      percent: 0,
    });
    assert.deepEqual(getNextTierProgress(250_000), {
      current: 'Bronze',
      next: 'Silver',
      remaining: 250_000,
      percent: 50,
    });
    assert.deepEqual(getNextTierProgress(500_000), {
      current: 'Silver',
      next: 'Gold',
      remaining: 1_500_000,
      percent: 0,
    });
    assert.deepEqual(getNextTierProgress(2_000_000), {
      current: 'Gold',
      next: null,
      remaining: 0,
      percent: 100,
    });

    assert.deepEqual(getLoyaltyView('SILVER', 652_528.5), {
      current: 'Silver',
      next: 'Gold',
      remaining: 1_347_471.5,
      percent: 10,
    });
    assert.deepEqual(getLoyaltyView('GOLD', 2_500_000), {
      current: 'Gold',
      next: null,
      remaining: 0,
      percent: 100,
    });
  });
});

describe('formatRelativeDateId', () => {
  const now = new Date('2026-12-05T12:00:00+07:00');
  it('formats Indonesian relative dates accurately', () => {
    assert.equal(formatRelativeDateId('2026-12-05T08:00:00+07:00', now), 'hari ini');
    assert.equal(formatRelativeDateId('2026-12-04T18:00:00+07:00', now), 'kemarin');
    assert.equal(formatRelativeDateId('2026-12-02T10:00:00+07:00', now), '3 hari lalu');
    assert.equal(formatRelativeDateId('2026-11-20T10:00:00+07:00', now), '2 minggu lalu');
    assert.equal(formatRelativeDateId('2026-09-01T10:00:00+07:00', now), '3 bulan lalu');
    assert.equal(formatRelativeDateId(null, now), 'Belum pernah');
  });
});

describe('customer utils (phone search & CSV)', () => {
  it('expands 08/62/+62 phone search variants', () => {
    const v1 = buildPhoneSearchVariants('08311234');
    assert.ok(v1.includes('08311234'));
    assert.ok(v1.includes('628311234'));
    assert.ok(v1.includes('+628311234'));

    const v2 = buildPhoneSearchVariants('628311234');
    assert.ok(v2.includes('08311234'));
  });

  it('escapes CSV cells and prepends UTF-8 BOM', () => {
    assert.equal(escapeCsvCell('Donat, "Enak"'), '"Donat, ""Enak"""');
    const csv = buildCsvWithBom(['nama', 'catatan'], [['Siti', 'Suka, coklat']]);
    assert.ok(csv.startsWith('\uFEFFnama,catatan\r\n'));
    assert.ok(csv.includes('Siti,"Suka, coklat"'));
  });
});

describe('loyalty threshold impact preview', () => {
  it('counts customers moving up, down, and unchanged', async () => {
    const { countLoyaltyThresholdImpact } = await import('../loyalty.ts');
    const impact = countLoyaltyThresholdImpact(
      [100_000, 700_000, 1_500_000, 2_500_000],
      { silverMin: 500_000, goldMin: 2_000_000 },
      { silverMin: 1_000_000, goldMin: 1_500_000 }
    );
    assert.deepEqual(impact, {
      movedUp: 1, // 1_500_000: Silver -> Gold
      movedDown: 1, // 700_000: Silver -> Bronze
      unchanged: 2, // 100_000 (Bronze) and 2_500_000 (Gold)
      total: 4,
    });
  });
});
