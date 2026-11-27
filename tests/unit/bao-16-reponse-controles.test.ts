/**
 * BAO-16, lot C du nettoyage des textes (D-274, CH-244) : réponse d'un assistant, famille des contrôles seulement.
 * Aucun caractère invisible brut : toujours des échappements (B1).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readAnswer } from '../../src/backend/modules/providers/answer';

const read = (raw: string) => readAnswer(raw, { entries: [], plain: true });
const textOf = (raw: string): string => {
  const r = read(raw);
  if (!r.ok) throw new Error('refusée');
  return r.answer.text;
};

describe('contrôles : lus dans CONTROL_CHARS', () => {
  it.each([
    ['C1 U+0085 retiré', 'A\u0085B', 'AB'],
    ['C1 U+009F retiré', 'A\u009FB', 'AB'],
    ['U+2028 devient un saut de ligne', 'A\u2028B', 'A\nB'],
    ['U+2029 devient un saut de ligne', 'A\u2029B', 'A\nB'],
    ['CRLF et CR seul deviennent \\n', 'A\r\nB\rC', 'A\nB\nC'],
    ['tabulation et \\n gardés', 'A\tB\nC', 'A\tB\nC'],
    ['C0 retirés (U+0007, U+000B, U+007F)', 'A\u0007B\u000BC\u007FD', 'ABCD'],
  ])('%s', (_n, raw, want) => expect(textOf(raw)).toBe(want));

  it.each([
    ['trait d’union conditionnel', 'a\u00ADb'],
    ['famille d’emoji (liants)', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'],
    ['U+200E et U+200F', 'a\u200Eb\u200Fc'],
    ['U+2060', 'a\u2060b'],
  ])('témoin Q1 gardé tel quel : %s', (_n, raw) => expect(textOf(raw)).toBe(raw));

  it.each([
    ['U+202E', 'a\u202Eb', 'ab'],
    ['U+202A', 'a\u202Ab', 'ab'],
    ['U+2066', 'a\u2066b', 'ab'],
    ['U+2069', 'a\u2069b', 'ab'],
  ])('R8 : marque de direction d’aujourd’hui toujours retirée (%s)', (_n, raw, want) => expect(textOf(raw)).toBe(want));

  it('la source lit CONTROL_CHARS et ne porte aucun caractère invisible brut', () => {
    const src = readFileSync('src/backend/modules/providers/answer.ts', 'utf8');
    expect(src).toContain('CONTROL_CHARS');
    expect(src).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u0080-\u009F\u2028\u2029\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/u);
  });
});
