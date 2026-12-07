export const STAFF_EMAIL_DOMAIN = 'staff.example.com';
export const STAFF_USERNAME_REGEX = /^[a-z0-9._]{3,20}$/;

const READABLE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';

export function usernameToInternalEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${STAFF_EMAIL_DOMAIN}`;
}

export function resolveLoginEmail(identifier: string): string {
  const trimmed = identifier.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  return usernameToInternalEmail(trimmed);
}

export function generateReadablePassword(length = 12): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += READABLE_CHARS[bytes[i] % READABLE_CHARS.length];
  }
  return out;
}

export interface CreateStaffInput {
  fullName: string;
  username: string;
  role: 'manager' | 'cashier';
  phone?: string | null;
  password: string;
}

export interface UpdateStaffInput {
  id: string;
  fullName: string;
  role: 'manager' | 'cashier';
  phone?: string | null;
}

export function validateCreateStaff(input: CreateStaffInput): {
  valid: boolean;
  fieldErrors: Record<string, string>;
  data?: {
    fullName: string;
    username: string;
    role: 'manager' | 'cashier';
    phone: string | null;
    password: string;
  };
} {
  const fieldErrors: Record<string, string> = {};
  const fullName = input.fullName?.trim() ?? '';
  const username = input.username?.trim().toLowerCase() ?? '';
  const phone = input.phone?.trim() || null;
  const password = input.password ?? '';

  if (fullName.length < 2) {
    fieldErrors.fullName = 'Nama lengkap minimal 2 karakter.';
  }
  if (!STAFF_USERNAME_REGEX.test(username)) {
    fieldErrors.username = 'Username harus 3–20 karakter huruf kecil, angka, titik, atau garis bawah.';
  }
  if (input.role !== 'manager' && input.role !== 'cashier') {
    fieldErrors.role = 'Peran harus Manajer atau Kasir.';
  }
  if (password.length < 8) {
    fieldErrors.password = 'Kata sandi minimal 8 karakter.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, fieldErrors };
  }

  return {
    valid: true,
    fieldErrors: {},
    data: { fullName, username, role: input.role, phone, password },
  };
}

export function validateUpdateStaff(input: UpdateStaffInput): {
  valid: boolean;
  fieldErrors: Record<string, string>;
  data?: { id: string; fullName: string; role: 'manager' | 'cashier'; phone: string | null };
} {
  const fieldErrors: Record<string, string> = {};
  const fullName = input.fullName?.trim() ?? '';
  const phone = input.phone?.trim() || null;

  if (!input.id) fieldErrors.id = 'ID karyawan wajib ada.';
  if (fullName.length < 2) fieldErrors.fullName = 'Nama lengkap minimal 2 karakter.';
  if (input.role !== 'manager' && input.role !== 'cashier') {
    fieldErrors.role = 'Peran harus Manajer atau Kasir.';
  }

  if (Object.keys(fieldErrors).length > 0) return { valid: false, fieldErrors };
  return { valid: true, fieldErrors: {}, data: { id: input.id, fullName, role: input.role, phone } };
}

export function validateResetPassword(password: string): {
  valid: boolean;
  error?: string;
} {
  if (!password || password.length < 8) {
    return { valid: false, error: 'Kata sandi baru minimal 8 karakter.' };
  }
  return { valid: true };
}
