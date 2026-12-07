import type { UserRole } from '@/types/database.types';
import {
  can,
  DEFAULT_PERMISSION_MATRIX,
  type PermissionMatrix,
} from './permissions.ts';
import { MENU_ITEMS, type MenuItemDef, type MenuKey } from './menu.ts';

const MOBILE_PRIORITY: readonly MenuKey[] = [
  'dashboard',
  'preorders',
  'orders',
  'customers',
  'products',
  'reports',
  'settings',
];

export interface MobileNavItem {
  key: MenuKey | 'more';
  label: string;
  href: string | null;
  badgeCount?: number;
}

export interface MobileNavModel {
  left: MobileNavItem[];
  right: MobileNavItem[];
  moreItems: MenuItemDef[];
  fab: { href: '/pos'; label: 'Kasir' } | null;
}

export interface MobileNavCounts {
  pendingApprovals?: number;
  openPreorders?: number;
}

export function buildMobileNav(
  role: UserRole | null | undefined,
  matrix: PermissionMatrix = DEFAULT_PERMISSION_MATRIX,
  counts: MobileNavCounts = {},
  menuItems: readonly MenuItemDef[] = MENU_ITEMS
): MobileNavModel {
  const hasPos = can(role, 'menu.pos', matrix);
  const byKey = new Map<MenuKey, MenuItemDef>();
  for (const item of menuItems) {
    byKey.set(item.key, item);
  }

  const allowed: MenuItemDef[] = [];
  for (const key of MOBILE_PRIORITY) {
    const def = byKey.get(key);
    if (!def) continue;
    if (can(role, def.permission, matrix)) {
      allowed.push(def);
    }
  }

  const toItem = (def: MenuItemDef): MobileNavItem => {
    let badgeCount = 0;
    if (def.key === 'orders') badgeCount = counts.pendingApprovals ?? 0;
    if (def.key === 'preorders') badgeCount = counts.openPreorders ?? 0;
    return {
      key: def.key,
      label: def.label,
      href: def.href,
      badgeCount: badgeCount > 0 ? badgeCount : undefined,
    };
  };

  let visible: MobileNavItem[];
  let moreItems: MenuItemDef[] = [];

  if (allowed.length <= 4) {
    visible = allowed.map(toItem);
  } else {
    visible = [
      ...allowed.slice(0, 3).map(toItem),
      { key: 'more', label: 'Lainnya', href: null },
    ];
    moreItems = allowed.slice(3);
  }

  const leftCount = Math.ceil(visible.length / 2);
  const left = visible.slice(0, leftCount);
  const right = visible.slice(leftCount);

  return {
    left,
    right,
    moreItems,
    fab: hasPos ? { href: '/pos', label: 'Kasir' } : null,
  };
}
