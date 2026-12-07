import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildMobileNav } from './mobile-nav.ts';
import { DEFAULT_PERMISSION_MATRIX, type PermissionMatrix } from './permissions.ts';
import { MENU_ITEMS } from './menu.ts';

describe('buildMobileNav', () => {
  it('owner with Pesanan gets 3 primary + Lainnya split 2/2 around Kasir FAB', () => {
    const nav = buildMobileNav('owner', DEFAULT_PERMISSION_MATRIX, {
      openPreorders: 4,
      pendingApprovals: 2,
    });
    assert.deepEqual(
      nav.left.map((i) => i.key),
      ['dashboard', 'preorders']
    );
    assert.deepEqual(
      nav.right.map((i) => i.key),
      ['orders', 'more']
    );
    assert.equal(nav.left[1].badgeCount, 4);
    assert.equal(nav.right[0].badgeCount, 2);
    assert.equal(nav.moreItems.length, 4);
    assert.deepEqual(nav.fab, { href: '/pos', label: 'Kasir' });
  });

  it('owner without Pesanan menu omits preorders cleanly', () => {
    const withoutPreorders = MENU_ITEMS.filter((m) => m.key !== 'preorders');
    const nav = buildMobileNav('owner', DEFAULT_PERMISSION_MATRIX, {}, withoutPreorders);
    assert.deepEqual(
      nav.left.map((i) => i.key),
      ['dashboard', 'orders']
    );
    assert.deepEqual(
      nav.right.map((i) => i.key),
      ['customers', 'more']
    );
  });

  it('cashier with only Transaksi + Pelanggan shows both without Lainnya', () => {
    const nav = buildMobileNav('cashier', DEFAULT_PERMISSION_MATRIX);
    assert.deepEqual(
      nav.left.map((i) => i.key),
      ['orders']
    );
    assert.deepEqual(
      nav.right.map((i) => i.key),
      ['customers']
    );
    assert.equal(nav.moreItems.length, 0);
    assert.deepEqual(nav.fab, { href: '/pos', label: 'Kasir' });
  });

  it('hides FAB when user has no menu.pos and handles single-menu user', () => {
    const custom: PermissionMatrix = {
      ...DEFAULT_PERMISSION_MATRIX,
      cashier: {
        ...DEFAULT_PERMISSION_MATRIX.cashier,
        'menu.pos': false,
        'menu.customers': false,
      },
    };
    const nav = buildMobileNav('cashier', custom);
    assert.equal(nav.fab, null);
    assert.deepEqual(
      nav.left.map((i) => i.key),
      ['orders']
    );
    assert.equal(nav.right.length, 0);
  });
});
