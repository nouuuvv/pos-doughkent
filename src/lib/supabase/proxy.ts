import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/types/database.types';
import { isPublicPwaPath } from '@/lib/pwa/sw-rules';

/**
 * Memperbarui cookie sesi Supabase dan memproteksi rute pada Next.js Proxy/Middleware.
 */
export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Integrasi mesin-ke-mesin (server-to-server) seperti Revenue API tidak menggunakan cookie sesi browser,
  // melainkan mekanisme autentikasi tersendiri (seperti Bearer API Key) yang divalidasi langsung oleh Route Handler.
  // Bypass proxy/middleware agar tidak dialihkan ke /login dan hindari pemanggilan auth yang tidak diperlukan.
  if (pathname.startsWith('/api/') || pathname.startsWith('/r/') || isPublicPwaPath(pathname)) {
    return NextResponse.next({
      request,
    });
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Jika environment variable belum terisi, jangan block agar tidak fatal crash
  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Validasi sesi autentikasi pengguna secara server-side
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthPage = pathname.startsWith('/login');

  // Pengguna belum login mencoba membuka halaman operasional dashboard
  if (!user && !isAuthPage) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    if (pathname !== '/') {
      url.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(url);
  }

  // Jika user aktif tetapi profilnya dinonaktifkan, keluarkan sesi dan arahkan ke /login?reason=nonaktif
  if (user && !isAuthPage) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_active')
      .eq('id', user.id)
      .maybeSingle();

    if ((profile as { is_active?: boolean } | null)?.is_active === false) {
      await supabase.auth.signOut();
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('reason', 'nonaktif');
      return NextResponse.redirect(url);
    }
  }

  // Pengguna sudah login mencoba membuka halaman login
  if (user && isAuthPage) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
