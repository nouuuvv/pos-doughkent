interface PgLikeError {
  code?: string;
  message?: string;
}

/**
 * Translates Postgres / Supabase / network errors into plain Indonesian.
 * Never leaks raw SQL or English error strings to the UI.
 */
export function mapDbError(error: unknown): string {
  const err = (error ?? {}) as PgLikeError;
  const code = typeof err.code === 'string' ? err.code : '';
  const rawMessage =
    typeof err.message === 'string'
      ? err.message
      : error instanceof Error
        ? error.message
        : '';

  if (code === '23505') return 'Data sudah ada.';
  if (code === '23514') return 'Nilai tidak valid.';
  if (code === '23503') return 'Data ini masih dipakai di tempat lain.';
  if (code === '42501') return 'Anda tidak punya izin untuk tindakan ini.';
  if (code === 'P0001' && rawMessage.trim()) return rawMessage.trim();

  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('timeout') ||
    lower.includes('econnrefused')
  ) {
    return 'Koneksi bermasalah. Coba lagi.';
  }

  console.error('[DB Error]', error);
  return 'Terjadi kesalahan sistem. Silakan coba lagi.';
}
