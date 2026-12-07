import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isIosSafariUserAgent,
  isPublicPwaPath,
  shouldCacheStaticAsset,
} from './sw-rules.ts';

describe('PWA Phase 1 Service Worker cache rules', () => {
  const origin = 'https://pos.puridonuts.id';

  it('caches static Next.js chunks, icons, and offline.html', () => {
    assert.equal(
      shouldCacheStaticAsset({
        method: 'GET',
        requestOrigin: origin,
        appOrigin: origin,
        pathname: '/_next/static/chunks/app.js',
      }),
      true
    );
    assert.equal(
      shouldCacheStaticAsset({
        method: 'GET',
        requestOrigin: origin,
        appOrigin: origin,
        pathname: '/icons/icon-192.png',
      }),
      true
    );
  });

  it('NEVER caches /api/*, auth/login, Supabase, RSC payloads, or authenticated HTML navigations', () => {
    assert.equal(
      shouldCacheStaticAsset({
        method: 'GET',
        requestOrigin: origin,
        appOrigin: origin,
        pathname: '/api/integrations/finance/revenue',
      }),
      false
    );
    assert.equal(
      shouldCacheStaticAsset({
        method: 'GET',
        requestOrigin: 'https://izcwclyadvgyjupbusfz.supabase.co',
        appOrigin: origin,
        pathname: '/rest/v1/orders',
      }),
      false
    );
    assert.equal(
      shouldCacheStaticAsset({
        method: 'GET',
        requestOrigin: origin,
        appOrigin: origin,
        pathname: '/pos',
        isNavigation: true,
      }),
      false
    );
    assert.equal(
      shouldCacheStaticAsset({
        method: 'GET',
        requestOrigin: origin,
        appOrigin: origin,
        pathname: '/orders',
        search: '?_rsc=abc123',
      }),
      false
    );
    assert.equal(
      shouldCacheStaticAsset({
        method: 'GET',
        requestOrigin: origin,
        appOrigin: origin,
        pathname: '/login',
      }),
      false
    );
  });

  it('detects iPhone, iPad, and iPadOS (Macintosh + touch) Safari, excluding Chrome/Firefox on iOS', () => {
    assert.equal(
      isIosSafariUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        5
      ),
      true
    );
    assert.equal(
      isIosSafariUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        5
      ),
      true
    );
    assert.equal(
      isIosSafariUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        0
      ),
      false
    );
    assert.equal(
      isIosSafariUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1',
        5
      ),
      false
    );
  });

  it('bypasses auth proxy only for public PWA paths while keeping /dashboard and /pos protected', () => {
    assert.equal(isPublicPwaPath('/manifest.webmanifest'), true);
    assert.equal(isPublicPwaPath('/sw.js'), true);
    assert.equal(isPublicPwaPath('/offline.html'), true);
    assert.equal(isPublicPwaPath('/icons/icon-192.png'), true);
    assert.equal(isPublicPwaPath('/icons/icon-maskable-512.png'), true);

    assert.equal(isPublicPwaPath('/dashboard'), false);
    assert.equal(isPublicPwaPath('/pos'), false);
    assert.equal(isPublicPwaPath('/orders'), false);
    assert.equal(isPublicPwaPath('/settings'), false);
  });
});
