import type { UserRole } from '@/types/database.types';
import {
  can,
  DEFAULT_PERMISSION_MATRIX,
  type MenuPermissionKey,
  type PermissionMatrix,
} from './permissions.ts';

export type MenuKey =
  | 'dashboard'
  | 'pos'
  | 'preorders'
  | 'orders'
  | 'customers'
  | 'products'
  | 'reports'
  | 'settings';

export interface MenuItemDef {
  key: MenuKey;
  label: string;
  href: string;
  permission: MenuPermissionKey;
  /** True for the primary "Buka Kasir" button rather than the nav list. */
  isPrimaryAction?: boolean;
}

export const ALWAYS_ALLOWED_ROUTES = ['/profile', '/notifications'] as const;

function stripQueryAndHash(href: string): string {
  const idx = href.search(/[?#]/);
  return idx === -1 ? href : href.slice(0, idx);
}

export function isAlwaysAllowedRoute(pathname: string): boolean {
  const clean = stripQueryAndHash(pathname);
  return ALWAYS_ALLOWED_ROUTES.some(
    (route) => clean === route || clean.startsWith(`${route}/`)
  );
}

export const MENU_ITEMS: readonly MenuItemDef[] = [
  { key: 'dashboard', label: 'Beranda', href: '/dashboard', permission: 'menu.dashboard' },
  { key: 'pos', label: 'Kasir', href: '/pos', permission: 'menu.pos', isPrimaryAction: true },
  { key: 'preorders', label: 'Pesanan', href: '/preorders', permission: 'menu.preorders' },
  { key: 'orders', label: 'Transaksi', href: '/orders', permission: 'menu.orders' },
  { key: 'customers', label: 'Pelanggan', href: '/customers', permission: 'menu.customers' },
  { key: 'products', label: 'Produk', href: '/products', permission: 'menu.products' },
  { key: 'reports', label: 'Laporan', href: '/reports', permission: 'menu.reports' },
  { key: 'settings', label: 'Pengaturan', href: '/settings', permission: 'menu.settings' },
];

export function canAccessHref(
  href: string | null | undefined,
  role: UserRole | null | undefined,
  matrix: PermissionMatrix = DEFAULT_PERMISSION_MATRIX
): boolean {
  if (!href || !href.startsWith('/')) return false;
  const pathname = stripQueryAndHash(href);
  if (isAlwaysAllowedRoute(pathname)) return true;

  const matched = MENU_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  if (!matched) return false;
  return can(role, matched.permission, matrix);
}

export function getHomeMenuItem(
  role: UserRole | null | undefined,
  matrix: PermissionMatrix = DEFAULT_PERMISSION_MATRIX
): MenuItemDef | null {
  for (const item of MENU_ITEMS) {
    if (item.key === 'pos') continue;
    if (can(role, item.permission, matrix)) {
      return item;
    }
  }
  return null;
}

export function getHomeHref(
  role: UserRole | null | undefined,
  matrix: PermissionMatrix = DEFAULT_PERMISSION_MATRIX
): string | null {
  return getHomeMenuItem(role, matrix)?.href ?? null;
}

export function getLandingHref(
  role: UserRole | null | undefined,
  matrix: PermissionMatrix = DEFAULT_PERMISSION_MATRIX
): string {
  if (role === 'cashier') return '/pos';
  for (const item of MENU_ITEMS) {
    if (can(role, item.permission, matrix)) {
      return item.href;
    }
  }
  return '/pos';
}

export function getFirstAllowedHref(
  role: UserRole | null | undefined,
  matrix: PermissionMatrix = DEFAULT_PERMISSION_MATRIX
): string {
  for (const item of MENU_ITEMS) {
    if (can(role, item.permission, matrix)) {
      return item.href;
    }
  }
  return '/pos';
}
