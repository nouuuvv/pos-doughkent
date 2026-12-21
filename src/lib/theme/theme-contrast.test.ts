import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function luminance(hex: string): number {
  const clean = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(clean.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function walkSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkSourceFiles(full));
    } else if (/\.(tsx|ts)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out;
}

describe('theme contrast & token regression guard', () => {
  it('never combines bg-accent with text-white in src', () => {
    const violations: string[] = [];
    for (const file of walkSourceFiles('src')) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (
          /\bbg-accent\b/.test(line) &&
          !/\bbg-accent-soft\b/.test(line) &&
          /\btext-white\b/.test(line)
        ) {
          violations.push(`${file}:${idx + 1}`);
        }
      });
    }
    assert.deepEqual(violations, []);
  });

  it('meets WCAG AA (>= 4.5:1) for light and dark token pairs', () => {
    const pairs: [string, string, string][] = [
      ['light ink/bg', '#141615', '#f8f8f6'],
      ['light ink/surface', '#141615', '#ffffff'],
      ['light ink-muted/surface', '#5c615e', '#ffffff'],
      ['light on-accent/accent', '#ffffff', '#2e2c29'],
      ['light bronze', '#8a5a2b', '#f6ebdf'],
      ['light silver', '#4b5563', '#eef0f2'],
      ['light gold', '#7a5c06', '#fbf3d6'],
      ['dark ink/bg', '#f1f0ec', '#121211'],
      ['dark ink/surface', '#f1f0ec', '#1b1b19'],
      ['dark ink-muted/surface', '#a8aaa5', '#1b1b19'],
      ['dark on-accent/accent', '#141615', '#ece9e2'],
      ['dark danger/danger-soft', '#f87171', '#2a1515'],
      ['dark success/success-soft', '#4ade80', '#12261a'],
      ['dark warning/warning-soft', '#fbbf24', '#2a2110'],
      ['dark bronze', '#e6b98a', '#2a1f15'],
      ['dark silver', '#cbd5e1', '#22262b'],
      ['dark gold', '#f5d565', '#2b2310'],
    ];

    for (const [name, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(ratio >= 4.5, `${name} contrast ${ratio.toFixed(2)}:1 is below 4.5:1`);
    }
  });
});
