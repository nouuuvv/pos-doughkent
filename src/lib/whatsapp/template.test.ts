import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWaLink,
  DEFAULT_WHATSAPP_TEMPLATES,
  renderTemplate,
  validateTemplate,
  whatsappTemplatesSchema,
} from './template.ts';

describe('whatsapp template engine', () => {
  it('validates allowed variables and catches unknown vars / unbalanced braces', () => {
    assert.equal(validateTemplate('Terima kasih, Kak {nama}!', 'receipt_greeting').valid, true);
    const unknown = validateTemplate('Halo {nam}!', 'receipt_greeting');
    assert.equal(unknown.valid, false);
    assert.ok(unknown.error?.includes('Variabel {nam} tidak dikenal'));

    assert.equal(validateTemplate('Halo {nama', 'greet').valid, false);
    assert.equal(validateTemplate('Halo nama}', 'greet').valid, false);
  });

  it('renders only whitelisted variables with safe fallbacks and ignores prototype keys', () => {
    const out = renderTemplate(
      'Halo Kak {nama} ({nama_lengkap}), {produk_favorit}, {terakhir_beli}, {level} {constructor} 😊',
      { nama: 'hikam aprilio', toko: 'Puri Donuts' },
      'greet'
    );
    assert.ok(out.includes('Halo Kak Hikam (hikam aprilio)'));
    assert.ok(out.includes('donat kami'));
    assert.ok(out.includes('beberapa waktu lalu'));
    assert.ok(out.includes('{constructor}'));
    assert.ok(out.includes('😊'));
    assert.ok(!out.includes('  '));
  });

  it('builds wa.me links with 62 normalization and validates schema', () => {
    assert.equal(buildWaLink('0812-3456-7890', 'Halo Kak!'), 'https://wa.me/6281234567890?text=Halo%20Kak!');
    assert.equal(buildWaLink('+62 812 3456 7890'), 'https://wa.me/6281234567890');
    assert.equal(buildWaLink(''), null);

    assert.equal(whatsappTemplatesSchema.safeParse(DEFAULT_WHATSAPP_TEMPLATES).success, true);
  });
});
