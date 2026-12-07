import { type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

/**
 * Next.js 16 Proxy Convention
 * Memperbarui cookie sesi Supabase dan memproteksi rute dashboard dari akses tidak terautentikasi.
 */
export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

// Untuk backward-compatibility jika Next.js runtime memeriksa nama middleware
export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - assets berekstensi gambar/font
     */
    '/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|sw\\.js|offline\\.html|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff|woff2)$).*)',
  ],
};
