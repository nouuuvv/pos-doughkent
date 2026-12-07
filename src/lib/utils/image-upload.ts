export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2MB

export const IMAGE_UPLOAD_PRESETS = {
  logo: { bucket: 'store-assets', pathPrefix: 'logo', maxSidePx: 512, quality: 0.85 },
  product: { bucket: 'product-images', pathPrefix: 'products', maxSidePx: 1200, quality: 0.85 },
  qris: { bucket: 'store-assets', pathPrefix: 'qris', maxSidePx: 1600, quality: 0.95 },
} as const;

export function validateImageFile(file: { type: string }): { valid: boolean; error?: string } {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return { valid: false, error: 'Format file salah. Gunakan JPG, PNG, atau WebP.' };
  }
  return { valid: true };
}

export function validateCompressedSize(sizeBytes: number): { valid: boolean; error?: string } {
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    return { valid: false, error: 'File terlalu besar. Maksimal ukuran gambar 2MB.' };
  }
  return { valid: true };
}

/** Scales dimensions so the longest side is <= maxSidePx without upscaling. */
export function computeTargetDimensions(
  width: number,
  height: number,
  maxSidePx: number
): { width: number; height: number } {
  if (width <= 0 || height <= 0 || maxSidePx <= 0) {
    return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  }
  const longest = Math.max(width, height);
  if (longest <= maxSidePx) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxSidePx / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Extracts the storage object path from a Supabase public URL for a given bucket. */
export function extractStoragePath(publicUrl: string | null | undefined, bucket: string): string | null {
  if (!publicUrl || !bucket) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  const raw = publicUrl.slice(idx + marker.length).split('?')[0];
  return raw ? decodeURIComponent(raw) : null;
}

export function translateUploadError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  if (lower.includes('row-level security') || lower.includes('permission') || lower.includes('unauthorized') || lower.includes('403')) {
    return 'Anda tidak punya izin untuk mengunggah gambar ini.';
  }
  if (lower.includes('payload too large') || lower.includes('file size') || lower.includes('413')) {
    return 'File terlalu besar. Maksimal ukuran gambar 2MB.';
  }
  return 'Gagal mengunggah gambar. Silakan coba lagi.';
}
