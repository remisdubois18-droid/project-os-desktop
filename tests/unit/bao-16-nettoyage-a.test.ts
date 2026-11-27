/**
 * BAO-16, lot A du nettoyage des textes (D-274, CH-247 ; UC-16) : collage, modèles de carte, noms de colonnes imprimés, par les
 * aides communes de `text.ts` (CH-12). Règle du rejeu (B2, B3 ; correction 1 du moment A) : au rejeu, seuls `CONTROL_CHARS` et
 * `DIRECTION_CHARS` sont refusés, la valeur reçue est gardée telle quelle. Aucun caractère invisible brut ici : échappements seuls (B1).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import { boardContentProblem } from '../../src/core/domain/board-model';
import { cleanLine, normalizePaste } from '../../src/core/domain/board-paste';
import { printColumnLabel } from '../../src/core/domain/board-print';
import { fieldsProblem, readTemplate, validateTemplateDraft, type TemplateDraft } from '../../src/core/domain/board-templates';
import { CONTROL_CHARS, DIRECTION_CHARS, hasInvisibleChar, stripInvisibleChars } from '../../src/core/domain/text';

const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';
const MAN_WOMAN = '\u{1f468}\u200d\u{1f469}';
const draft = (over: Partial<TemplateDraft> = {}): TemplateDraft => ({ title: 'Modèle', fields: {}, labelNames: ['Urgent'], entries: ['Première'], ...over });
const TITLE_REFUSED = 'Le titre du modèle est obligatoire et ne contient ni saut de ligne ni caractère de contrôle.';
const KEY_REFUSED = 'Un nom de champ du modèle n’est pas permis.';

describe('DIRECTION_CHARS : une seule source des marques et isolats de direction (correction 1)', () => {
  it('source, drapeaux, et chaque marque refusée par `hasInvisibleChar` ; U+061C hors de la constante mais refusé à l’origine', () => {
    expect(DIRECTION_CHARS.source).toBe('[\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]');
    expect(DIRECTION_CHARS.flags).toBe('');
    for (const cp of [0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069]) {
      const c = String.fromCodePoint(cp);
      expect(DIRECTION_CHARS.test(c)).toBe(true);
      expect(hasInvisibleChar(`a${c}b`)).toBe(true);
    }
    expect(DIRECTION_CHARS.test('\u061c')).toBe(false);
    expect(hasInvisibleChar('a\u061cb')).toBe(true);
    for (const c of ['\u00ad', '\u200b', '\u200d', '\u2028', '\u0000', 'a']) expect(DIRECTION_CHARS.test(c)).toBe(false);
  });
  it('`scanInvisibleChars` réemploie la constante : aucune seconde liste des marques de direction dans `text.ts`', () => {
    const source = readFileSync('src/core/domain/text.ts', 'utf8');
    expect(source.match(/u202a-/gi)).toHaveLength(1);
    expect(source).toContain('DIRECTION_CHARS.source');
  });
});

describe('cleanLine : aide commune (collage et modèles)', () => {
  it.each([
    ['famille gardée entière', FAMILY, FAMILY],
    ['trait d’union conditionnel retiré', 'a\u00adb', 'ab'],
    ['U+061C retiré', 'a\u061cb', 'ab'],
    ['liant U+2060 retiré', 'a\u2060b', 'ab'],
    ['étiquette seule retirée', 'a\u{e0067}b', 'ab'],
    ['sélecteur mal placé retiré', 'a\ufe0fb', 'ab'],
    ['U+202E retiré', 'a\u202eb', 'ab'],
    ['tabulation : une espace', 'a\tb', 'a b'],
    ['contrôles et sauts retirés', 'a\u0000\u0085\u2028b', 'ab'],
    ['blancs aux bouts rognés', '  a b  ', 'a b'],
    ['drapeau d’Écosse gardé', '\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}', '\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}'],
  ])('%s', (_name, input, expected) => {
    expect(cleanLine(input)).toBe(expected);
  });
  it.each([
    ['ZWJ après un trait d’union conditionnel', '\u{1f468}\u00ad\u200d\u{1f469}'],
    ['ZWJ doublé', '\u{1f468}\u200d\u200d\u{1f469}'],
    ['sélecteur orphelin', '\ufe0fa\ufe0f'],
    ['mélange', ` \t${FAMILY}\u200b\u200d\u{1f469}\u00ad\ufe0f\u202e `],
    ['sélecteur après un blanc rogné', ' \ufe0f\u2764\ufe0f '],
    ['touche', '1\ufe0f\u20e3\u200b\ufe0f\u20e3'],
  ])('idempotente (correction 7) : %s', (_name, input) => {
    const once = cleanLine(input);
    expect(cleanLine(once)).toBe(once);
    expect(hasInvisibleChar(once)).toBe(false);
  });
  it('le collage garde la famille et retire U+00AD ; une puce reste retirée', () => {
    expect(normalizePaste(`- ${FAMILY}\na\u00adb\n\u200b`)).toEqual({ ok: true, lines: [FAMILY, 'ab'] });
  });
  it('aucune liste locale d’invisibles dans `board-paste.ts` (CH-12)', () => {
    const source = readFileSync('src/core/domain/board-paste.ts', 'utf8');
    expect(source).toContain('stripInvisibleChars');
    expect(source).not.toMatch(/\\u200B|\\u202A|\\p\{Cc\}/i);
  });
});

describe('validateTemplateDraft : règle nouvelle à l’origine, rejeu sans refus nouveau (B2, B3)', () => {
  it.each([
    ['U+00AD', 'a\u00adb'],
    ['U+061C', 'a\u061cb'],
    ['U+2060', 'a\u2060b'],
    ['étiquette', 'a\u{e0067}b'],
  ])('à l’origine, un titre qui porte %s est refusé, phrase inchangée', (_name, title) => {
    expect(validateTemplateDraft(draft({ title }))).toBe(TITLE_REFUSED);
    expect(validateTemplateDraft(draft({ title }), { replayed: false })).toBe(TITLE_REFUSED);
  });
  it('à l’origine, une famille est admise dans le titre, une étiquette et une case', () => {
    expect(validateTemplateDraft(draft({ title: FAMILY, labelNames: [FAMILY], entries: [FAMILY] }))).toBeNull();
  });
  it.each([
    ['titre', draft({ title: 'a\u00adb' })],
    ['étiquette', draft({ labelNames: ['a\u00adb'] })],
    ['case', draft({ entries: ['a\u00adb'] })],
    ['clé de champ', draft({ fields: { 'a\u00adb': 'x' } })],
  ])('au rejeu, U+00AD dans un(e) %s est gardé tel quel (aucun refus)', (_name, d) => {
    expect(validateTemplateDraft(d, { replayed: true })).toBeNull();
  });
  it('à l’origine, une clé de champ qui porte U+00AD est refusée', () => {
    expect(validateTemplateDraft(draft({ fields: { 'a\u00adb': 'x' } }))).toBe(KEY_REFUSED);
  });
  it.each([
    ['contrôle', 'a\u0000b'],
    ['saut de ligne', 'a\nb'],
    ['U+2028', 'a\u2028b'],
    ['U+202E', '\u202eabc'],
    ['U+200F', 'a\u200fb'],
    ['U+2066', 'a\u2066b'],
    ['blanc au début', ' a'],
    ['vide', ''],
  ])('au rejeu, %s reste refusé', (_name, title) => {
    expect(validateTemplateDraft(draft({ title }), { replayed: true })).toBe(TITLE_REFUSED);
  });
  it.each([
    ['contrôle', 'a\u0000b'],
    ['U+202E', 'a\u202eb'],
    ['blanc au bout', 'a '],
  ])('au rejeu, une clé de champ avec %s reste refusée', (_name, key) => {
    expect(validateTemplateDraft(draft({ fields: { [key]: 'x' } }), { replayed: true })).toBe(KEY_REFUSED);
  });
});

describe('fieldsProblem : clé de champ gardée jugée sur les contrôles et les blancs (correction 2)', () => {
  it('par défaut (lecture), une clé qui porte U+00AD, U+200B ou une famille reste lisible', () => {
    for (const k of ['a\u00adb', 'a\u200bb', FAMILY]) expect(fieldsProblem({ [k]: 'x' })).toBeNull();
  });
  it('par défaut, contrôle, marque de direction et blancs aux bouts restent refusés', () => {
    for (const k of ['a\u0000b', 'a\u202eb', ' a', 'a\u2028b', '']) expect(fieldsProblem({ [k]: 'x' })).toBe(KEY_REFUSED);
  });
  it('`fresh: true` (saisie nouvelle) : la règle nouvelle', () => {
    expect(fieldsProblem({ 'a\u00adb': 'x' }, { fresh: true })).toBe(KEY_REFUSED);
    expect(fieldsProblem({ [FAMILY]: 'x' }, { fresh: true })).toBeNull();
  });
  it('une copie de tableau dont une clé de champ porte U+00AD reste lisible (`board-model.ts`, valeur par défaut)', () => {
    const card = { column: null, typeKey: 'carte', title: 'Carte', fields: { 'a\u00adb': 'x' }, labelNames: [], lists: [] };
    const template = { typeKey: 'carte', title: 'Modèle', fields: { 'a\u00adb': 'x' }, labelNames: [], entries: [] };
    expect(boardContentProblem({ columns: [], intake: null, labels: [], templates: [template], cards: [card] })).toBeNull();
  });
});

describe('readTemplate : un modèle ancien ne devient jamais inutilisable par la règle nouvelle', () => {
  const row = (over: Record<string, unknown> = {}) => ({ id: 'm1', typeKey: 'action', title: 'Modèle', fields: '{}', labelNames: ['Urgent'], entries: ['Case'], ...over });
  it('clé de champ avec U+00AD : utilisable, la clé gardée telle quelle', () => {
    const read = readTemplate(row({ fields: JSON.stringify({ 'a\u00adb': 'x' }) }));
    expect(read.usable).toBe(true);
    if (read.usable) expect(read.fields).toEqual({ 'a\u00adb': 'x' });
  });
  it('textes gardés nettoyés pour l’affichage, la famille gardée', () => {
    const read = readTemplate(row({ title: 'Mo\u00addèle', labelNames: ['Ur\u2060gent', FAMILY], entries: [`a\u00adb ${FAMILY}`] }));
    expect(read).toEqual({ usable: true, title: 'Modèle', fields: {}, labelNames: ['Urgent', FAMILY], entries: [`ab ${FAMILY}`] });
  });
});

describe('printColumnLabel : B5, nettoyer, couper, nettoyer encore', () => {
  it('ZWJ à cheval sur la coupe (correction 3) : sans le second nettoyage, le nom finirait par U+200D', () => {
    const name = `${'x'.repeat(57)}${MAN_WOMAN}`;
    expect(name.indexOf('\u200d')).toBe(59);
    expect(cutColumnName(stripInvisibleChars(name)).endsWith('\u200d')).toBe(true);
    const label = printColumnLabel(name);
    expect(label).toBe(`${'x'.repeat(57)}\u{1f468}`);
    expect(hasInvisibleChar(label)).toBe(false);
    expect(printColumnLabel(label)).toBe(label);
  });
  it.each([
    ['invisible retiré', 'a\u00adb', 'ab'],
    ['famille gardée', `Équipe ${FAMILY}`, `Équipe ${FAMILY}`],
    ['contrôle : une espace', 'a\u0000b', 'a b'],
    ['espaces réduites après retrait', 'a \u200b b', 'a b'],
    ['rien de visible', '\u200b\u00ad', 'Sans nom'],
    ['sélecteur à la coupe : le pictogramme sort avec lui (`cutColumnName`)', `${'x'.repeat(59)}\u2764\ufe0f`, 'x'.repeat(59)],
  ])('%s', (_name, input, expected) => {
    expect(printColumnLabel(input)).toBe(expected);
  });
  it.each([
    `${'x'.repeat(57)}${MAN_WOMAN}`,
    `${'x'.repeat(58)}${MAN_WOMAN}`,
    `${'x'.repeat(56)} ${FAMILY}`,
    `${'x'.repeat(59)}\u2764\ufe0f`,
    `${'x'.repeat(58)}\u00ad\u{1f468}\u200d`,
    ` \u200b a \t b \u202e `,
  ])('idempotente : %j', (input) => {
    const once = printColumnLabel(input);
    expect(printColumnLabel(once)).toBe(once);
    expect(once.length).toBeLessThanOrEqual(60);
    expect(CONTROL_CHARS.test(once)).toBe(false);
    expect(hasInvisibleChar(once)).toBe(false);
  });
});

describe('B1 : aucun caractère invisible brut dans les sources du lot', () => {
  it.each(['src/core/domain/board-paste.ts', 'src/core/domain/board-templates.ts', 'src/core/domain/board-print.ts', 'src/core/domain/text.ts', 'tests/unit/bao-16-nettoyage-a.test.ts'])('%s', (path) => {
    expect(hasInvisibleChar(readFileSync(path, 'utf8'), { tab: true, lineBreaks: true })).toBe(false);
  });
});
