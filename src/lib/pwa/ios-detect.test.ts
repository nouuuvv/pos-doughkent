import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectIosInstallEnvironment } from './ios-detect.ts';

describe('detectIosInstallEnvironment', () => {
  it('detects iPhone Safari', () => {
    const res = detectIosInstallEnvironment(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      5
    );
    assert.equal(res.isIos, true);
    assert.equal(res.device, 'iphone');
    assert.equal(res.isInAppOrNonSafari, false);
  });

  it('detects iPadOS Safari reporting as Macintosh with touch points', () => {
    const res = detectIosInstallEnvironment(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      5
    );
    assert.equal(res.isIos, true);
    assert.equal(res.isIpad, true);
    assert.equal(res.device, 'ipad');
    assert.equal(res.isInAppOrNonSafari, false);
  });

  it('detects Chrome on iOS (CriOS) as non-Safari', () => {
    const res = detectIosInstallEnvironment(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1',
      5
    );
    assert.equal(res.isIos, true);
    assert.equal(res.isInAppOrNonSafari, true);
  });

  it('detects Instagram / WhatsApp in-app browser on iOS', () => {
    const ig = detectIosInstallEnvironment(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0.0',
      5
    );
    assert.equal(ig.isIos, true);
    assert.equal(ig.isInAppOrNonSafari, true);

    const wa = detectIosInstallEnvironment(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) WhatsApp/2.24.20',
      5
    );
    assert.equal(wa.isIos, true);
    assert.equal(wa.isInAppOrNonSafari, true);
  });
});
