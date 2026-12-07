/**
 * Pure mirror of the Phase 1 Service Worker cache rules in public/sw.js.
 */
export function shouldCacheStaticAsset(input: {
  method: string;
  requestOrigin: string;
  appOrigin: string;
  pathname: string;
  search?: string;
  isNavigation?: boolean;
  isRscHeader?: boolean;
}): boolean {
  if (input.method !== 'GET') return false;
  if (input.requestOrigin !== input.appOrigin) return false;
  if (input.isNavigation) return false;
  if (input.isRscHeader) return false;
  if (input.search && input.search.includes('_rsc=')) return false;
  if (input.pathname.startsWith('/api/')) return false;
  if (input.pathname.startsWith('/login') || input.pathname.startsWith('/auth')) return false;

  return (
    input.pathname.startsWith('/_next/static/') ||
    input.pathname.startsWith('/icons/') ||
    input.pathname === '/offline.html'
  );
}

/**
 * Detects iOS / iPadOS Safari (including iPadOS desktop-mode UA with Macintosh + touch points).
 */
export function isIosSafariUserAgent(userAgent: string, maxTouchPoints = 0): boolean {
  const isIosDevice =
    /iPad|iPhone|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  const isSafari = /Safari/.test(userAgent) && !/CriOS|FxiOS|EdgiOS/.test(userAgent);
  return isIosDevice && isSafari;
}

const PUBLIC_PWA_EXACT_PATHS = new Set([
  '/manifest.webmanifest',
  '/sw.js',
  '/offline.html',
]);

/**
 * Public PWA assets that must bypass auth proxy/middleware so browsers can
 * fetch the manifest and register the service worker without cookies.
 */
export function isPublicPwaPath(pathname: string): boolean {
  return PUBLIC_PWA_EXACT_PATHS.has(pathname) || pathname.startsWith('/icons/');
}
