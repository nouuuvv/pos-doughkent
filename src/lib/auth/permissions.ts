import type { UserRole } from '@/types/database.types';

export type MenuPermissionKey =
  | 'menu.dashboard'
  | 'menu.pos'
  | 'menu.preorders'
  | 'menu.orders'
  | 'menu.customers'
  | 'menu.products'
  | 'menu.reports'
  | 'menu.settings';

export type FeaturePermissionKey =
  | 'pos.discount'
  | 'pos.preorder'
  | 'preorders.manage'
  | 'orders.view_all'
  | 'orders.void'
  | 'customers.manage'
  | 'customers.delete'
  | 'products.manage'
  | 'reports.export'
  | 'staff.view'
  | 'staff.reset_pin';

export type PermissionKey = MenuPermissionKey | FeaturePermissionKey;

export interface FeatureMeta {
  key: FeaturePermissionKey;
  label: string;
  description: string;
  parentMenu: MenuPermissionKey;
}

export interface MenuPermissionMeta {
  key: MenuPermissionKey;
  label: string;
  description: string;
  lockedOn?: boolean;
  features: readonly FeatureMeta[];
}

export const MENU_PERMISSION_TREE: readonly MenuPermissionMeta[] = [
  {
    key: 'menu.dashboard',
    label: 'Beranda',
    description: 'Ringkasan penjualan harian dan produk terlaris.',
    features: [],
  },
  {
    key: 'menu.pos',
    label: 'Kasir (POS)',
    description: 'Layar transaksi kasir utama.',
    lockedOn: true,
    features: [
      {
        key: 'pos.discount',
        label: 'Berikan diskon di kasir',
        description: 'Boleh menerapkan potongan harga saat transaksi.',
        parentMenu: 'menu.pos',
      },
      {
        key: 'pos.preorder',
        label: 'Catat pre-order di kasir',
        description: 'Boleh membuat pesanan pre-order baru dari layar kasir.',
        parentMenu: 'menu.pos',
      },
    ],
  },
  {
    key: 'menu.preorders',
    label: 'Pesanan (Pre-order)',
    description: 'Jadwal produksi, pengiriman, dan pelunasan pre-order.',
    features: [
      {
        key: 'preorders.manage',
        label: 'Kelola status & pelunasan pre-order',
        description: 'Boleh mengubah status produksi/antar, menerima pembayaran, dan membatalkan pre-order.',
        parentMenu: 'menu.preorders',
      },
    ],
  },
  {
    key: 'menu.orders',
    label: 'Transaksi',
    description: 'Riwayat pesanan dan cetak ulang struk.',
    features: [
      {
        key: 'orders.view_all',
        label: 'Lihat transaksi semua kasir',
        description: 'Jika mati, hanya melihat transaksi yang dibuat sendiri.',
        parentMenu: 'menu.orders',
      },
      {
        key: 'orders.void',
        label: 'Batalkan transaksi (void)',
        description: 'Boleh membatalkan transaksi atau menyetujui pengajuan pembatalan.',
        parentMenu: 'menu.orders',
      },
    ],
  },
  {
    key: 'menu.customers',
    label: 'Pelanggan',
    description: 'Daftar pelanggan dan riwayat belanja.',
    features: [
      {
        key: 'customers.manage',
        label: 'Tambah & ubah pelanggan',
        description: 'Boleh mencatat dan memperbarui data pelanggan.',
        parentMenu: 'menu.customers',
      },
      {
        key: 'customers.delete',
        label: 'Hapus pelanggan',
        description: 'Boleh menghapus data pelanggan dari daftar.',
        parentMenu: 'menu.customers',
      },
    ],
  },
  {
    key: 'menu.products',
    label: 'Produk',
    description: 'Daftar katalog menu dan harga.',
    features: [
      {
        key: 'products.manage',
        label: 'Tambah & ubah produk',
        description: 'Boleh menambah, mengubah harga, dan mengatur ketersediaan.',
        parentMenu: 'menu.products',
      },
    ],
  },
  {
    key: 'menu.reports',
    label: 'Laporan',
    description: 'Laporan penjualan, produk, dan metode pembayaran.',
    features: [
      {
        key: 'reports.export',
        label: 'Ekspor laporan (PDF & CSV)',
        description: 'Boleh mengunduh laporan ke PDF atau CSV.',
        parentMenu: 'menu.reports',
      },
    ],
  },
  {
    key: 'menu.settings',
    label: 'Pengaturan',
    description: 'Melihat pengaturan toko (hanya lihat untuk non-owner).',
    features: [
      {
        key: 'staff.view',
        label: 'Lihat daftar karyawan',
        description: 'Boleh melihat daftar staf yang terdaftar.',
        parentMenu: 'menu.settings',
      },
      {
        key: 'staff.reset_pin',
        label: 'Setujui permintaan reset PIN kasir',
        description: 'Boleh menyetujui reset PIN sementara khusus akun kasir.',
        parentMenu: 'menu.settings',
      },
    ],
  },
];

export const PERMISSION_DEPENDENCIES: Record<FeaturePermissionKey, MenuPermissionKey> = {
  'pos.discount': 'menu.pos',
  'pos.preorder': 'menu.pos',
  'preorders.manage': 'menu.preorders',
  'orders.view_all': 'menu.orders',
  'orders.void': 'menu.orders',
  'customers.manage': 'menu.customers',
  'customers.delete': 'menu.customers',
  'products.manage': 'menu.products',
  'reports.export': 'menu.reports',
  'staff.view': 'menu.settings',
  'staff.reset_pin': 'menu.settings',
};

export const OWNER_ONLY_PERMISSIONS: readonly { label: string; description: string }[] = [
  {
    label: 'Ubah toko, struk & pembayaran',
    description: 'Mengatur profil toko, tampilan struk, dan metode pembayaran.',
  },
  {
    label: 'Kelola karyawan',
    description: 'Menambah, menonaktifkan, atau mengatur ulang kata sandi staf.',
  },
  {
    label: 'Ubah hak akses',
    description: 'Mengatur izin peran Manajer dan Kasir.',
  },
  {
    label: 'Lihat log aktivitas',
    description: 'Melihat riwayat perubahan pengaturan dan karyawan.',
  },
  {
    label: 'Hapus produk',
    description: 'Menghapus produk secara permanen dari katalog.',
  },
  {
    label: 'Kelola integrasi API',
    description: 'Membuat, memutar, mengunci, atau mencabut kunci API integrasi Finance.',
  },
];

export type RolePermissionMap = Record<PermissionKey, boolean>;
export type PermissionMatrix = Record<'manager' | 'cashier', RolePermissionMap>;

export const DEFAULT_PERMISSION_MATRIX: PermissionMatrix = {
  manager: {
    'menu.dashboard': true,
    'menu.pos': true,
    'menu.preorders': true,
    'menu.orders': true,
    'menu.customers': true,
    'menu.products': true,
    'menu.reports': true,
    'menu.settings': true,
    'pos.discount': true,
    'pos.preorder': true,
    'preorders.manage': true,
    'orders.view_all': true,
    'orders.void': true,
    'customers.manage': true,
    'customers.delete': true,
    'products.manage': true,
    'reports.export': true,
    'staff.view': true,
    'staff.reset_pin': true,
  },
  cashier: {
    'menu.dashboard': false,
    'menu.pos': true,
    'menu.preorders': false,
    'menu.orders': true,
    'menu.customers': true,
    'menu.products': false,
    'menu.reports': false,
    'menu.settings': false,
    'pos.discount': true,
    'pos.preorder': true,
    'preorders.manage': false,
    'orders.view_all': false,
    'orders.void': false,
    'customers.manage': true,
    'customers.delete': false,
    'products.manage': false,
    'reports.export': false,
    'staff.view': false,
    'staff.reset_pin': false,
  },
};

/** Enforces menu.pos = true and disables any feature whose parent menu is off. */
export function normalizePermissionsForRole(input: RolePermissionMap): RolePermissionMap {
  const next: RolePermissionMap = { ...input, 'menu.pos': true };
  for (const [feature, parentMenu] of Object.entries(PERMISSION_DEPENDENCIES) as Array<
    [FeaturePermissionKey, MenuPermissionKey]
  >) {
    if (!next[parentMenu]) {
      next[feature] = false;
    }
  }
  return next;
}

export function can(
  role: UserRole | null | undefined,
  key: PermissionKey,
  matrix: PermissionMatrix = DEFAULT_PERMISSION_MATRIX
): boolean {
  if (!role) return false;
  if (role === 'owner') return true;
  const roleMap = matrix[role];
  if (!roleMap) return false;
  if (key in PERMISSION_DEPENDENCIES) {
    const parent = PERMISSION_DEPENDENCIES[key as FeaturePermissionKey];
    if (!roleMap[parent]) return false;
  }
  return Boolean(roleMap[key]);
}

export function buildMatrixFromRows(
  rows: Array<{ role: string; permission: string; allowed: boolean }> | null | undefined
): PermissionMatrix {
  const matrix: PermissionMatrix = {
    manager: { ...DEFAULT_PERMISSION_MATRIX.manager },
    cashier: { ...DEFAULT_PERMISSION_MATRIX.cashier },
  };
  if (!rows) return matrix;
  for (const row of rows) {
    if (
      (row.role === 'manager' || row.role === 'cashier') &&
      row.permission in matrix[row.role]
    ) {
      matrix[row.role][row.permission as PermissionKey] = Boolean(row.allowed);
    }
  }
  return {
    manager: normalizePermissionsForRole(matrix.manager),
    cashier: normalizePermissionsForRole(matrix.cashier),
  };
}
