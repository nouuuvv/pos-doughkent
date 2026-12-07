import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMatrixFromRows,
  can,
  DEFAULT_PERMISSION_MATRIX,
  normalizePermissionsForRole,
} from './permissions.ts';
import { getFirstAllowedHref } from './menu.ts';

describe('permissions & menu routing', () => {
  it('owner always has every permission', () => {
    assert.equal(can('owner', 'menu.dashboard', DEFAULT_PERMISSION_MATRIX), true);
    assert.equal(can('owner', 'orders.view_all', DEFAULT_PERMISSION_MATRIX), true);
  });

  it('null or undefined role has no permissions', () => {
    assert.equal(can(null, 'pos.discount', DEFAULT_PERMISSION_MATRIX), false);
    assert.equal(can(undefined, 'menu.products', DEFAULT_PERMISSION_MATRIX), false);
  });

  it('normalizePermissionsForRole keeps menu.pos on and turns off child features when menu is off', () => {
    const normalized = normalizePermissionsForRole({
      ...DEFAULT_PERMISSION_MATRIX.manager,
      'menu.pos': false,
      'menu.products': false,
      'products.manage': true,
      'menu.reports': false,
      'reports.export': true,
    });
    assert.equal(normalized['menu.pos'], true);
    assert.equal(normalized['products.manage'], false);
    assert.equal(normalized['reports.export'], false);
  });

  it('getFirstAllowedHref routes cashier to /pos and manager/owner to /dashboard', () => {
    assert.equal(getFirstAllowedHref('cashier', DEFAULT_PERMISSION_MATRIX), '/pos');
    assert.equal(getFirstAllowedHref('manager', DEFAULT_PERMISSION_MATRIX), '/dashboard');
    assert.equal(getFirstAllowedHref('owner', DEFAULT_PERMISSION_MATRIX), '/dashboard');

    const custom = buildMatrixFromRows([
      { role: 'cashier', permission: 'menu.dashboard', allowed: true },
    ]);
    assert.equal(getFirstAllowedHref('cashier', custom), '/dashboard');
  });
});
