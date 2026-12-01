/**
 * BAO-16, lot B du nettoyage des textes (D-274, CH-248 ; UC-16) : noms de règles, responsables de case, titres de listes, par les
 * aides communes de `text.ts` (CH-12). À l'origine, `hasInvisibleChar` sans option, sauf pour la valeur déjà gardée (`kept`,
 * comparée après `trim()`) ; au rejeu, `CONTROL_CHARS` et `DIRECTION_CHARS` seuls (B2, B3 ; correction 1). Phrases de refus
 * inchangées. Échappements seuls (B1).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanRuleName } from '../../src/core/domain/automation-rules';
import { cutColumnName } from '../../src/core/domain/board';
import { normalizeAssignee } from '../../src/core/domain/checklist-cases';
import { normalizeListTitle } from '../../src/core/domain/checklist-lists';
import { hasInvisibleChar } from '../../src/core/domain/text';

const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';
const RULE_REFUSED = 'Le nom d’une règle ne peut pas contenir de caractère de commande, de marque de direction ou de signe invisible.';
const ASSIGNEE_REFUSED = 'Le nom du responsable contient un caractère qui ne peut pas s’écrire.';
const LIST_REFUSED = 'Le titre de la liste contient un caractère qui ne peut pas s’écrire.';

type J = { replayed?: boolean; kept?: string | null };
/** Les trois aides, ramenées à « valeur gardée » ou « phrase de refus ». */
const AIDS: [string, (v: string, j?: J) => string, string][] = [
  ['nom de règle', (v, j) => { const r = cleanRuleName(v, j); return r.ok ? `ok:${r.value}` : r.message; }, RULE_REFUSED],
  ['responsable', (v, j) => { const r = normalizeAssignee(v, j); return r.ok ? `ok:${r.value ?? ''}` : r.message; }, ASSIGNEE_REFUSED],
  ['titre de liste', (v, j) => { const r = normalizeListTitle(v, j); return r.ok ? `ok:${r.title}` : r.message; }, LIST_REFUSED],
];
const CASES = AIDS.flatMap(([name, aid, refused]) => [{ name, aid, refused }]);

describe.each(CASES)('$name', ({ aid, refused }) => {
  it('famille admise à l’origine', () => {
    expect(aid(FAMILY)).toBe(`ok:${FAMILY}`);
  });
  it.each([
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
  ])('à l’origine, %s refusé, phrase d’aujourd’hui', (_n, v) => {
    expect(aid(v)).toBe(refused);
    expect(aid(v, { replayed: false, kept: null })).toBe(refused);
  });
  it('valeur déjà gardée (`kept`) avec U+00AD : admise telle quelle, comparée après `trim()`', () => {
    expect(aid('a\u00adb', { kept: 'a\u00adb' })).toBe('ok:a\u00adb');
    expect(aid('  a\u00adb ', { kept: 'a\u00adb' })).toBe('ok:a\u00adb');
    expect(aid('a\u00adbc', { kept: 'a\u00adb' })).toBe(refused);
  });
  it.each([
    ['U+00AD', 'a\u00adb'],
    ['U+061C', 'a\u061cb'],
    ['U+200B', 'a\u200bb'],
    ['étiquette', 'a\u{e0067}b'],
  ])('au rejeu, %s gardé tel quel (aucun refus nouveau)', (_n, v) => {
    expect(aid(v, { replayed: true })).toBe(`ok:${v}`);
  });
  it.each([
    ['contrôle', 'a\u0000b'],
    ['saut de ligne', 'a\nb'],
    ['U+2028 (limite écrite)', 'a\u2028b'],
    ['U+202E', 'a\u202eb'],
    ['U+200E', 'a\u200eb'],
    ['U+2068', 'a\u2068b'],
  ])('au rejeu, %s reste refusé', (_n, v) => {
    expect(aid(v, { replayed: true })).toBe(refused);
  });
});

describe('cleanRuleName : B5 (correction 4)', () => {
  it('ZWJ à cheval sur la coupe : sans le second nettoyage, le nom finirait par U+200D', () => {
    const name = `${'x'.repeat(57)}\u{1f468}\u200d\u{1f469}`;
    expect(cutColumnName(name).endsWith('\u200d')).toBe(true);
    const r = cleanRuleName(name);
    expect(r).toEqual({ ok: true, value: `${'x'.repeat(57)}\u{1f468}` });
  });
  it.each([
    `${'x'.repeat(57)}\u{1f468}\u200d\u{1f469}`,
    `${'x'.repeat(56)} ${FAMILY}`,
    `  a   b ${FAMILY}  `,
    'x'.repeat(200),
    '',
    FAMILY,
  ])('idempotent : %j', (raw) => {
    const once = cleanRuleName(raw);
    expect(once.ok).toBe(true);
    if (!once.ok) return;
    expect(cleanRuleName(once.value)).toEqual(once);
    expect(hasInvisibleChar(once.value)).toBe(false);
  });
  it('nom absent : « sans nom » ; nom qui n’est pas un texte : refus inchangé', () => {
    expect(cleanRuleName(undefined)).toEqual({ ok: true, value: '' });
    expect(cleanRuleName(3)).toEqual({ ok: false, message: 'Le nom d’une règle est un texte.' });
  });
  it('un nom gardé avec U+00AD n’est pas modifié par le second nettoyage', () => {
    expect(cleanRuleName('Rè\u00adgle', { kept: 'Rè\u00adgle' })).toEqual({ ok: true, value: 'Rè\u00adgle' });
    expect(cleanRuleName('Rè\u00adgle', { replayed: true })).toEqual({ ok: true, value: 'Rè\u00adgle' });
  });
});

describe('CH-12 et B1 : aucune liste locale, aucun caractère invisible brut', () => {
  it.each(['src/core/domain/automation-rules.ts', 'src/core/domain/checklist-cases.ts', 'src/core/domain/checklist-lists.ts'])('%s', (path) => {
    const source = readFileSync(path, 'utf8');
    expect(hasInvisibleChar(source, { tab: true, lineBreaks: true })).toBe(false);
    expect(source).not.toMatch(/FORBIDDEN_IN_NAME|const CONTROL =|\\u007f-\\u009f/);
    expect(source).not.toMatch(/CONTROL_CHARS\.test|DIRECTION_CHARS\.test/);
    expect(source).toContain('rejectsText');
  });
  it('cet essai', () => {
    expect(hasInvisibleChar(readFileSync('tests/unit/bao-16-nettoyage-b.test.ts', 'utf8'), { tab: true, lineBreaks: true })).toBe(false);
  });
});
