/**
 * Plain-Indonesian relative date formatter for customer last-order timestamps.
 */
export function formatRelativeDateId(
  iso: string | null | undefined,
  now: Date = new Date()
): string {
  if (!iso) return 'Belum pernah';
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return '-';

  const startOfNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.floor((startOfNow - startOfTarget) / 86_400_000);

  if (diffDays <= 0) return 'hari ini';
  if (diffDays === 1) return 'kemarin';
  if (diffDays < 7) return `${diffDays} hari lalu`;
  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return `${weeks} minggu lalu`;
  }
  const months = Math.floor(diffDays / 30);
  if (months < 12) return `${months} bulan lalu`;
  const years = Math.floor(months / 12);
  return `${years} tahun lalu`;
}
