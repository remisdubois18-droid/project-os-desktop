/**
 * BAO-16, lot E du nettoyage des textes (D-274, CH-249 ; UC-42) : motif d'un don ou d'une reprise, jugé par `hasInvisibleChar`
 * (CH-12) à la place de la liste locale. Les appelants (`projectfile.reclaim`, `projectfile.take`) sont « station » : jamais rejoués,
 * B3 sans objet. `motive_invalid` inchangé. Échappements seuls (B1).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { judgeMotive } from '../../src/core/domain/project-relay';
import { hasInvisibleChar } from '../../src/core/domain/text';

const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';
const INVALID = { ok: false, reason: 'motive_invalid' };

describe('judgeMotive : un motif nouveau', () => {
  it.each([
    ['U+00AD', 'Pour la\u00adrecette'],
    ['U+2028', 'ab\u2028cd'],
    ['U+2029', 'ab\u2029cd'],
    ['U+200B', 'ab\u200bcd'],
    ['U+FEFF', 'ab\ufeffcd'],
    ['étiquette', 'ab\u{e0067}cd'],
    ['non-caractère', 'ab\ufdd0cd'],
    ['sélecteur mal placé', 'ab\ufe0fcd'],
    ['saut de ligne', 'ab\ncd'],
    ['retour chariot', 'ab\rcd'],
    ['tabulation', 'ab\tcd'],
    ['U+061C', 'ab\u061ccd'],
    ['U+202E', 'ab\u202ecd'],
    ['C1', 'ab\u0085cd'],
    ['contrôle', 'a\u0000bc'],
  ])('%s refusé (`motive_invalid`)', (_n, v) => {
    expect(judgeMotive(v)).toEqual(INVALID);
  });
  it.each([
    ['famille', `Absent ${FAMILY}`],
    ['drapeau d’Écosse', 'Retour \u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}'],
    ['touche', 'Priorité 1\ufe0f\u20e3'],
    ['cœur', 'Merci \u2764\ufe0f'],
    ['texte ordinaire', 'Paul est absent'],
  ])('%s admis', (_n, v) => {
    expect(judgeMotive(v)).toEqual({ ok: true, value: v });
  });
});

describe('CH-12 et B1 : `project-relay.ts`', () => {
  it('aucune liste locale du motif, aucun caractère invisible brut', () => {
    const source = readFileSync('src/core/domain/project-relay.ts', 'utf8');
    expect(source).not.toContain('CONTROL_OR_DIRECTION');
    expect(source).toContain('hasInvisibleChar(value)');
    expect(hasInvisibleChar(source, { tab: true, lineBreaks: true })).toBe(false);
  });
  it('cet essai', () => {
    expect(hasInvisibleChar(readFileSync('tests/unit/bao-16-nettoyage-e.test.ts', 'utf8'), { tab: true, lineBreaks: true })).toBe(false);
  });
});
