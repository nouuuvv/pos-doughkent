import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessHref,
  getHomeHref,
  getHomeMenuItem,
  getLandingHref,
} from './menu.ts';
import { DEFAULT_PERMISSION_MATRIX, type PermissionMatrix } from './permissions.ts';

describe('menu access helpers', () => {
  it('computes home and landing hrefs for default roles', () => {
    assert.equal(getHomeHref('owner', DEFAULT_PERMISSION_MATRIX), '/dashboard');
    assert.equal(getLandingHref('owner', DEFAULT_PERMISSION_MATRIX), '/dashboard');

    assert.equal(getHomeHref('manager', DEFAULT_PERMISSION_MATRIX), '/dashboard');
    assert.equal(getLandingHref('manager', DEFAULT_PERMISSION_MATRIX), '/dashboard');

    assert.equal(getHomeHref('cashier', DEFAULT_PERMISSION_MATRIX), '/orders');
    assert.equal(getHomeMenuItem('cashier', DEFAULT_PERMISSION_MATRIX)?.label, 'Transaksi');
    assert.equal(getLandingHref('cashier', DEFAULT_PERMISSION_MATRIX), '/pos');
  });

  it('returns null home href for a POS-only cashier', () => {
    const posOnlyMatrix: PermissionMatrix = {
      ...DEFAULT_PERMISSION_MATRIX,
      cashier: {
        ...DEFAULT_PERMISSION_MATRIX.cashier,
        'menu.dashboard': false,
        'menu.orders': false,
        'menu.customers': false,
        'menu.products': false,
        'menu.reports': false,
        'menu.settings': false,
      },
    };
    assert.equal(getHomeHref('cashier', posOnlyMatrix), null);
    assert.equal(getLandingHref('cashier', posOnlyMatrix), '/pos');
  });

  it('checks canAccessHref with query strings, subpaths, and always-allowed routes', () => {
    assert.equal(canAccessHref('/profile', 'cashier', DEFAULT_PERMISSION_MATRIX), true);
    assert.equal(canAccessHref('/profile/pin-baru', 'cashier', DEFAULT_PERMISSION_MATRIX), true);
    assert.equal(canAccessHref('/notifications', 'cashier', DEFAULT_PERMISSION_MATRIX), true);
    assert.equal(canAccessHref('/orders?page=2', 'cashier', DEFAULT_PERMISSION_MATRIX), true);
    assert.equal(canAccessHref('/orders/123', 'cashier', DEFAULT_PERMISSION_MATRIX), true);
    assert.equal(canAccessHref('/dashboard', 'cashier', DEFAULT_PERMISSION_MATRIX), false);
    assert.equal(canAccessHref('/settings?tab=tim', 'cashier', DEFAULT_PERMISSION_MATRIX), false);
    assert.equal(canAccessHref('/settings?tab=tim', 'owner', DEFAULT_PERMISSION_MATRIX), true);
    assert.equal(canAccessHref('https://evil.com', 'owner', DEFAULT_PERMISSION_MATRIX), false);
  });
});
