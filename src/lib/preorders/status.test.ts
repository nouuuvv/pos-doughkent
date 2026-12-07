import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canTransitionFulfillmentStatus } from './status.ts';
import { createPreorderSchema } from '../validation/preorder.ts';

describe('Pre-Order status transitions & validation', () => {
  it('enforces forward, 1-step-back, and ANTAR-only DIKIRIM transitions', () => {
    assert.equal(canTransitionFulfillmentStatus('BARU', 'DIPRODUKSI', 'ANTAR'), true);
    assert.equal(canTransitionFulfillmentStatus('BARU', 'SELESAI', 'ANTAR'), false);
    assert.equal(canTransitionFulfillmentStatus('SIAP', 'DIKIRIM', 'ANTAR'), true);
    assert.equal(canTransitionFulfillmentStatus('SIAP', 'DIKIRIM', 'AMBIL'), false);
    assert.equal(canTransitionFulfillmentStatus('SIAP', 'SELESAI', 'AMBIL'), true);
    assert.equal(canTransitionFulfillmentStatus('DIPRODUKSI', 'BARU', 'AMBIL'), true);
  });

  it('validates ANTAR address, Google Maps URL allowlist, and future schedule', () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const ok = createPreorderSchema.safeParse({
      customer_id: '7471760c-c51b-42e6-ab03-7d3a88b1b355',
      handover_type: 'ANTAR',
      scheduled_at: future,
      delivery_address: 'Jl. Ahmad Yani No. 12, Banyuwangi',
      delivery_map_url: 'https://maps.app.goo.gl/abc123',
      delivery_fee: 10000,
    });
    assert.equal(ok.success, true);

    const badMap = createPreorderSchema.safeParse({
      customer_id: '7471760c-c51b-42e6-ab03-7d3a88b1b355',
      handover_type: 'AMBIL',
      scheduled_at: future,
      delivery_map_url: 'https://evil.com/maps',
    });
    assert.equal(badMap.success, false);

    const shortAddr = createPreorderSchema.safeParse({
      customer_id: '7471760c-c51b-42e6-ab03-7d3a88b1b355',
      handover_type: 'ANTAR',
      scheduled_at: future,
      delivery_address: 'Jl. A',
    });
    assert.equal(shortAddr.success, false);
  });
});
