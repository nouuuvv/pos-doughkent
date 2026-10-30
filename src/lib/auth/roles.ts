import type { UserRole } from '@/types/database.types';

export type { UserRole };

/**
 * Memeriksa apakah role pengguna termasuk dalam daftar role yang diizinkan.
 */
export function hasRole(userRole: UserRole | undefined | null, allowedRoles: UserRole[]): boolean {
  if (!userRole) return false;
  return allowedRoles.includes(userRole);
}

/**
 * Memeriksa apakah pengguna memiliki hak akses Owner.
 */
export function isOwner(role: UserRole | undefined | null): boolean {
  return role === 'owner';
}

/**
 * Memeriksa apakah pengguna memiliki hak akses Manager atau Owner.
 */
export function isManagerOrOwner(role: UserRole | undefined | null): boolean {
  return role === 'owner' || role === 'manager';
}

/**
 * Mengubah kode role menjadi label tampilan bahasa Indonesia yang ramah pengguna.
 */
export function formatRoleLabel(role: UserRole | undefined | null): string {
  switch (role) {
    case 'owner':
      return 'Owner / Pemilik';
    case 'manager':
      return 'Manajer Operasional';
    case 'cashier':
      return 'Kasir Toko';
    default:
      return 'Staf Kasir';
  }
}
