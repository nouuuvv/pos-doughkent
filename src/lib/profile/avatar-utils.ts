export const ALLOWED_AVATAR_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_AVATAR_BYTES = 1_048_576; // 1 MB

export function validateAvatarFile(file: {
  type: string;
  size: number;
}): { valid: boolean; error?: string } {
  if (!ALLOWED_AVATAR_MIME_TYPES.includes(file.type as (typeof ALLOWED_AVATAR_MIME_TYPES)[number])) {
    return { valid: false, error: 'Format foto harus PNG, JPEG, atau WebP.' };
  }
  if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
    return { valid: false, error: 'Ukuran foto maksimal 1 MB.' };
  }
  return { valid: true };
}

export function isOwnedAvatarUrl(url: string, userId: string): boolean {
  if (!url || !userId) return false;
  const marker = `/storage/v1/object/public/avatars/${userId}/`;
  return url.includes(marker);
}
