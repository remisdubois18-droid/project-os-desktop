/** D-1084 : ce qui se calcule sans moteur dans la reconnaissance du texte des scans. */
import { expect, it } from 'vitest';
import { checkScanResult, SCAN_LIMITS, scanKindOf, skewAngle, textOfWords } from '../../src/core/documents/scan-text';

/** Page blanche de 600 sur 800 avec vingt lignes de « mots », penchée de `degrees`. */
function pageOf(degrees: number): Uint8Array {
  const [w, h] = [600, 800];
  const gray = new Uint8Array(w * h).fill(245);
  const slope = Math.tan((degrees * Math.PI) / 180);
  for (let line = 0; line < 20; line++)
    for (let x = 60; x < 540; x++) {
      if (x % 40 < 8) continue;
      for (let t = 0; t < 8; t++) {
        const y = Math.round(100 + line * 30 + t + (x - w / 2) * slope);
        if (y >= 0 && y < h) gray[y * w + x] = 30;
      }
    }
  return gray;
}

it('mesure de combien une page est penchée, et laisse une page droite ou vide', () => {
  expect(skewAngle(pageOf(0), 600, 800)).toBe(0);
  expect(skewAngle(pageOf(2), 600, 800)).toBeCloseTo(2, 0);
  expect(skewAngle(pageOf(-3), 600, 800)).toBeCloseTo(-3, 0);
  expect(skewAngle(new Uint8Array(600 * 800).fill(250), 600, 800)).toBe(0);
  expect(skewAngle(new Uint8Array(0), 0, 0)).toBe(0);
});

it('garde les mots sûrs, ligne par ligne, et rien d’une photo', () => {
  const word = (text: string, confidence: number, endOfLine = false) => ({ text, confidence, endOfLine });
  expect(textOfWords([word('Réserves', 0.95), word('levées', 0.9, true), word('xzq', 0.2), word('hier', 0.8, true)])).toBe('Réserves levées\nhier');
  expect(textOfWords([word('le', 0.6), ...Array.from({ length: 8 }, () => word('vq', 0.1))])).toBe('');
  expect(textOfWords([word('|', 0.9), word('—', 0.9)])).toBe('');
});

it('refuse un résultat hors forme ou hors bornes', () => {
  expect(checkScanResult({ ok: true, pages: ['a'], cut: false, autre: 1 })).toEqual({ ok: true, pages: ['a'], cut: false });
  expect(checkScanResult({ ok: false, error: 'unreadable' })).toEqual({ ok: false, error: 'unreadable' });
  for (const bad of [null, 'x', { ok: true, pages: [1], cut: false }, { ok: true, pages: ['a'] }, { ok: false, error: 'autre' }, { ok: true, pages: Array(SCAN_LIMITS.maxPages + 1).fill(''), cut: false }, { ok: true, pages: ['x'.repeat(SCAN_LIMITS.maxChars + 1)], cut: false }]) expect(checkScanResult(bad)).toBeNull();
});

it('reconnaît les fichiers concernés à leur nom', () => {
  expect(['a.PDF', 'b.jpeg', 'c.png', 'd.tif', 'e.docx', 'pdf'].map(scanKindOf)).toEqual(['pdf', 'image', 'image', null, null, null]);
});
