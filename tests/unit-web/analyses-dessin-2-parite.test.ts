/**
 * ANALYSES-DESSIN, étape AD-2 (B-AD2) — parité de `drawingLabel` (noyau des analyses) avec `cleanLabel` (écran des schémas,
 * `features/diagrams/model-ops.ts`) sur le même jeu : contrôles, `\r\n`, `U+2028`, espaces, 299 à 302 signes, caractère hors du
 * plan de base à la borne. **Seul écart admis et nommé : le « … » final** quand le texte est raccourci (il prend la place du
 * dernier signe, pour rester dans la borne du modèle).
 */
import { describe, expect, it } from 'vitest';
import { drawingLabel } from '../../src/core/analyses/drawing-label';
import { DIAGRAM_LIMITS } from '../../src/core/diagrams';
import { cleanLabel } from '../../src/renderer/features/diagrams/model-ops';

const astral = '\u{1F41F}'; // poisson, deux unités UTF-16
const SET: string[] = [
  '',
  '   ',
  'simple',
  '  espaces   au   milieu  ',
  'a\u0000b\u001fc\u007fd\u009fe',
  'ligne 1\r\nligne 2',
  'avant\u2028après\u2029fin',
  '\ttabulé\t',
  'x'.repeat(299),
  'x'.repeat(300),
  'x'.repeat(301),
  'x'.repeat(302),
  'x'.repeat(299) + astral,
  'x'.repeat(298) + astral,
  'x'.repeat(298) + astral + 'y',
  'x'.repeat(297) + astral + 'yy',
  `${'mot '.repeat(80)}`,
  ' '.repeat(10) + 'x'.repeat(301),
];

describe('AD-2 : parité drawingLabel / cleanLabel', () => {
  it('textes non raccourcis : identiques', () => {
    for (const t of SET) {
      const flat = cleanLabel(t);
      const d = drawingLabel(t);
      if (!d.endsWith('…')) expect(d, JSON.stringify(t)).toBe(flat);
    }
  });

  it('textes raccourcis : seul écart, le « … » final ; borne du modèle tenue ; aucun demi-caractère', () => {
    let shortenedCount = 0;
    for (const t of SET) {
      const flat = cleanLabel(t);
      const d = drawingLabel(t);
      const isShort = flat.length < t.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/ {2,}/g, ' ').trim().length;
      expect(d.endsWith('…'), JSON.stringify(t)).toBe(isShort);
      if (!isShort) continue;
      shortenedCount += 1;
      const head = d.slice(0, -1);
      expect(flat.startsWith(head), JSON.stringify(t)).toBe(true);
      expect(d.length).toBeLessThanOrEqual(DIAGRAM_LIMITS.labelChars);
      expect(/[\uD800-\uDBFF]$/.test(head)).toBe(false);
      expect(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(d)).toBe(false);
    }
    expect(shortenedCount).toBeGreaterThanOrEqual(5);
  });

  it('cas à la borne écrits à la main', () => {
    expect(drawingLabel('x'.repeat(300))).toBe('x'.repeat(300));
    expect(drawingLabel('x'.repeat(301))).toBe('x'.repeat(299) + '…');
    expect(drawingLabel('x'.repeat(298) + astral + 'y')).toBe('x'.repeat(298) + '…');
    expect(drawingLabel('a\r\nb')).toBe('a b');
    expect(drawingLabel('a\u2028b')).toBe(cleanLabel('a\u2028b'));
  });
});
