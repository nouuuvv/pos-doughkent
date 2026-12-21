export const DUPLICATE_PRODUCT_NAME_MESSAGE =
  'Nama produk sudah ada. Bedakan dengan ukuran/isi, contoh: Box Doughkent isi 12.';

export const PRODUCT_NAME_HINT =
  'Bedakan varian dengan ukuran/isi, contoh: Box Doughkent isi 12.';

export function normalizeProductName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function productNameKey(name: string): string {
  return normalizeProductName(name).toLowerCase();
}

export function findDuplicateProduct<T extends { id: string; name: string }>(
  products: readonly T[],
  name: string,
  excludeId?: string
): T | undefined {
  const key = productNameKey(name);
  if (!key) return undefined;
  return products.find((p) => p.id !== excludeId && productNameKey(p.name) === key);
}

export function compareProductsNatural(
  a: { category?: string | null; name: string },
  b: { category?: string | null; name: string }
): number {
  const catCmp = (a.category ?? '').localeCompare(b.category ?? '', 'id', {
    numeric: true,
    sensitivity: 'base',
  });
  if (catCmp !== 0) return catCmp;
  return a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' });
}

export function isProductNameUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string; details?: string };
  if (e.code === '23505') {
    const text = `${e.message ?? ''} ${e.details ?? ''}`.toLowerCase();
    return text.includes('products_name_unique') || text.includes('lower(btrim(name))');
  }
  return false;
}
