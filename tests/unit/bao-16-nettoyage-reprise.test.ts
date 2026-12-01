/**
 * BAO-16, reprise du nettoyage des textes (D-274, moment A, CH-278 ; UC-16, UC-42) : l'aide commune `rejectsText` (BAO-16-D14,
 * partie « lot B ») compose, mot pour mot, la règle d'aujourd'hui : à l'origine `hasInvisibleChar`, au rejeu `CONTROL_CHARS` et
 * `DIRECTION_CHARS` seuls, la valeur déjà gardée (`kept`, comparée après `trim()`) jamais jugée de nouveau. Les quatre appelants
 * la réemploient. Échappements seuls (B1).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as text from '../../src/core/domain/text';
import { CONTROL_CHARS, DIRECTION_CHARS, hasInvisibleChar } from '../../src/core/domain/text';

type J = { replayed?: boolean; kept?: string | null };
const rejectsText = (value: string, j?: J): boolean => {
  const aid = (text as Record<string, unknown>).rejectsText as ((v: string, j?: J) => boolean) | undefined;
  expect(typeof aid, '`rejectsText` est exportée par `text.ts`').toBe('function');
  return aid!(value, j);
};
/** L'ancienne composition, recopiée des quatre appelants avant la reprise. */
const before = (value: string, { replayed = false, kept = null }: J = {}): boolean =>
  value.trim() !== kept && (replayed ? CONTROL_CHARS.test(value) || DIRECTION_CHARS.test(value) : hasInvisibleChar(value));

const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';

describe('`rejectsText` : les personnes', () => {
  it('Marc, « a U+00AD b » : refusé à l’origine ; reçu : admis ; gardé (blancs autour) : admis', () => {
    const v = 'a\u00adb';
    expect(rejectsText(v)).toBe(true);
    expect(rejectsText(v, { replayed: false, kept: null })).toBe(true);
    expect(rejectsText(v, { replayed: true })).toBe(false);
    expect(rejectsText(`  ${v} `, { kept: v })).toBe(false);
    expect(rejectsText(v, { kept: v })).toBe(false);
  });
  it('Paul, « a U+202E b » : refusé à l’origine, au rejeu, et s’il diffère de la valeur gardée', () => {
    const v = 'a\u202eb';
    expect(rejectsText(v)).toBe(true);
    expect(rejectsText(v, { replayed: true })).toBe(true);
    expect(rejectsText(v, { kept: 'a\u202ebc' })).toBe(true);
    expect(rejectsText(v, { replayed: true, kept: 'autre' })).toBe(true);
  });
  it.each([[{}], [{ replayed: true }], [{ kept: FAMILY }], [{ replayed: true, kept: 'autre' }]])('Claire, une famille : admise (%j)', (j: J) => {
    expect(rejectsText(FAMILY, j)).toBe(false);
    expect(rejectsText(`Équipe ${FAMILY}`, j)).toBe(false);
  });
  it('Hugo : « a U+2028 b » refusé à l’origine et au rejeu ; « a U+061C b » refusé à l’origine, admis au rejeu', () => {
    expect(rejectsText('a\u2028b')).toBe(true);
    expect(rejectsText('a\u2028b', { replayed: true })).toBe(true);
    expect(rejectsText('a\u061cb')).toBe(true);
    expect(rejectsText('a\u061cb', { replayed: true })).toBe(false);
  });
});

/** Les quatorze valeurs du lot B (unité, l. 33-47), plus famille, vide, blancs aux bouts. */
const VALUES: [string, string][] = [
  ['U+00AD', 'a\u00adb'],
  ['U+2028', 'a\u2028b'],
  ['U+2029', 'a\u2029b'],
  ['U+061C', 'a\u061cb'],
  ['U+200B', 'a\u200bb'],
  ['U+FEFF', 'a\ufeffb'],
  ['étiquette', 'a\u{e0067}b'],
  ['sélecteur mal placé', 'a\ufe0fb'],
  ['non-caractère', 'a\ufdd0b'],
  ['saut de ligne', 'a\nb'],
  ['retour chariot', 'a\rb'],
  ['tabulation', 'a\tb'],
  ['C1', 'a\u0085b'],
  ['U+202E', 'a\u202eb'],
  ['famille', FAMILY],
  ['vide', ''],
  ['blancs aux bouts', '  a b  '],
  ['blancs et U+00AD', ' a\u00adb '],
];
const COMBOS = (v: string): J[] => [
  { replayed: false, kept: null },
  { replayed: true, kept: null },
  { replayed: false, kept: v.trim() },
  { replayed: true, kept: v.trim() },
];

describe('équivalence avec l’ancienne composition', () => {
  it.each(VALUES)('%s : même réponse pour les quatre combinaisons `replayed` × `kept`', (_n, v) => {
    for (const j of COMBOS(v)) expect(rejectsText(v, j), JSON.stringify(j)).toBe(before(v, j));
    expect(rejectsText(v)).toBe(before(v));
  });
});

const CALLERS = ['src/core/domain/automation-rules.ts', 'src/core/domain/checklist-cases.ts', 'src/core/domain/checklist-lists.ts', 'src/core/domain/board-templates.ts'];

describe('CH-12 et B1 : source', () => {
  it.each(CALLERS)('%s réemploie `rejectsText`, plus l’ancienne composition', (path) => {
    const source = readFileSync(path, 'utf8');
    expect(source).not.toMatch(/CONTROL_CHARS\.test|DIRECTION_CHARS\.test/);
    expect(source).toMatch(/rejectsText\(/);
    expect(hasInvisibleChar(source, { tab: true, lineBreaks: true })).toBe(false);
  });
  it('`text.ts` : une seule définition, qui réemploie les constantes et l’aide sans écrire de classe de caractères', () => {
    const source = readFileSync('src/core/domain/text.ts', 'utf8');
    expect(source.match(/export function rejectsText\(/g)).toHaveLength(1);
    const body = source.slice(source.indexOf('export function rejectsText('));
    const fn = body.slice(0, body.indexOf('\n}\n') + 2);
    for (const name of ['CONTROL_CHARS.test', 'DIRECTION_CHARS.test', 'hasInvisibleChar(', '.trim()']) expect(fn).toContain(name);
    expect(fn).not.toMatch(/\[\\\\u|\\u[0-9a-f]{4}|new RegExp|options/i);
    expect(hasInvisibleChar(source, { tab: true, lineBreaks: true })).toBe(false);
  });
  it('cet essai', () => {
    expect(hasInvisibleChar(readFileSync('tests/unit/bao-16-nettoyage-reprise.test.ts', 'utf8'), { tab: true, lineBreaks: true })).toBe(false);
  });
});
