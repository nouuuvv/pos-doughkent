import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// Design-system semantic tokens from src/app/globals.css
const TOKENS = {
  bg: '#F8F8F6',
  surface: '#FFFFFF',
  subtle: '#F1F1EE',
  ink: '#171918',
  inkMuted: '#575C59',
  accent: '#187042',
  danger: '#B42318',
  success: '#15693B',
  warning: '#9A5B13',
};

describe('WCAG 2.1 token contrast ratios', () => {
  it('ensures all normal text/background token pairs meet >= 4.5:1', () => {
    const pairs: Array<[string, string, string]> = [
      ['ink on bg', TOKENS.ink, TOKENS.bg],
      ['ink on surface', TOKENS.ink, TOKENS.surface],
      ['ink on subtle', TOKENS.ink, TOKENS.subtle],
      ['ink-muted on bg', TOKENS.inkMuted, TOKENS.bg],
      ['ink-muted on surface', TOKENS.inkMuted, TOKENS.surface],
      ['ink-muted on subtle', TOKENS.inkMuted, TOKENS.subtle],
      ['accent on surface', TOKENS.accent, TOKENS.surface],
      ['white on accent', '#FFFFFF', TOKENS.accent],
      ['danger on surface', TOKENS.danger, TOKENS.surface],
      ['success on surface', TOKENS.success, TOKENS.surface],
      ['warning on surface', TOKENS.warning, TOKENS.surface],
    ];

    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(
        ratio >= 4.5,
        `Contrast for ${label} (${fg} on ${bg}) is ${ratio.toFixed(2)}:1, expected >= 4.5:1`
      );
    }
  });
});
