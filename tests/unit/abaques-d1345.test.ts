/** Abaques (D-1345 à D-1347), calcul pur : ce qu'une grille refuse, ce qu'on en tire, ce qu'on écrit en commentaire. */
import { describe, expect, it } from 'vitest';
import { characterCount, COMMENT_TEXT_MAX } from '../../src/core/domain/card-notes';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { templatesMigrations } from '../../src/backend/modules/templates/migrations';
import { workTemplatesMigrations } from '../../src/backend/modules/worktemplates/migrations';
import {
  ABACUS_LIMITS, added, checkWorkTemplate, conversion, convertLoad, draftOf, encodeWorkTemplate, estimate, estimateText, filled, moved, parseWorkTemplate, readDraft, readLoad, removed, renamed, workTemplateOutline, type Abacus,
} from '../../src/core/work-templates';

const abacus: Abacus = { kind: 'abacus', unit: 'j', note: 'Contrôle compris.', sizes: ['Petite', 'Grande'], levels: ['Simple', 'Complexe'], loads: [[0.5, 1.25], [3, null]] };

describe('contenu', () => {
  it('se garde et se relit, et se lit en texte', () => {
    expect(parseWorkTemplate(encodeWorkTemplate(abacus).text)).toEqual(abacus);
    expect(workTemplateOutline(abacus)).toBe('Petite : Simple 0,5 j | Complexe 1,25 j\nGrande : Simple 3 j | Complexe —\nUnité : j\nContrôle compris.');
  });
  it.each([
    ['deux tailles du même nom', { sizes: ['Petite', 'petite '] }],
    ['deux complexités du même nom', { levels: ['Simple', 'SIMPLE'] }],
    ['une ligne en moins', { loads: [[1, 2]] }],
    ['une case en moins', { loads: [[1, 2], [3]] }],
    ['une charge nulle', { loads: [[0, 1], [1, 1]] }],
    ['une charge négative', { loads: [[-1, 1], [1, 1]] }],
    ['trois décimales', { loads: [[0.125, 1], [1, 1]] }],
    ['une unité vide', { unit: ' ' }],
    ['trop de tailles', { sizes: Array.from({ length: ABACUS_LIMITS.sizes + 1 }, (_, i) => `T${i}`), loads: Array.from({ length: ABACUS_LIMITS.sizes + 1 }, () => [1, 1]) }],
    ['un champ en plus', { autre: 1 }],
  ])('refuse %s', (_name, over) => {
    expect(() => checkWorkTemplate({ ...abacus, ...over })).toThrow(/abîmé/);
  });
});

describe('estimation', () => {
  it('additionne les cases, chacune autant de fois que dit', () => {
    expect(estimate(abacus, [{ size: 0, level: 0, count: 3 }, { size: 1, level: 0, count: 2 }])).toEqual({ ok: true, parts: [1.5, 6], total: 7.5 });
    const tenth: Abacus = { ...abacus, loads: [[0.1, 0.2], [0.7, null]] };
    expect(estimate(tenth, [{ size: 0, level: 0, count: 1 }, { size: 0, level: 1, count: 1 }])).toMatchObject({ total: 0.3 });
  });
  it.each([
    ['empty', []],
    ['cell', [{ size: 1, level: 1, count: 1 }]],
    ['cell', [{ size: 9, level: 0, count: 1 }]],
    ['count', [{ size: 0, level: 0, count: 0 }]],
    ['count', [{ size: 0, level: 0, count: 1.5 }]],
    ['count', [{ size: 0, level: 0, count: Number.NaN }]],
  ])('refuse : %s', (reason, lines) => {
    expect(estimate(abacus, lines)).toEqual({ ok: false, reason });
  });
  it('convertit les heures et les jours, jamais une autre unité', () => {
    expect([conversion('j', 'jours'), conversion('Points', 'points'), conversion('h', 'j'), conversion('points', 'j')]).toEqual(['same', 'same', 'hours', 'none']);
    expect(convertLoad(3, 'j', 'h', 7)).toBe(21);
    expect(convertLoad(10, 'h', 'j', 7)).toBe(1.43);
    expect(convertLoad(10, 'h', 'j', 0)).toBeNull();
    expect(convertLoad(10, 'points', 'j', 7)).toBeNull();
    expect(convertLoad(10, 'points', 'points', 7)).toBe(10);
  });
  it('écrit son détail, avec les heures par jour quand elles ont compté', () => {
    const lines = [{ size: 0, level: 1, count: 2 }, { size: 1, level: 0, count: 1 }];
    expect(estimateText({ title: 'Écrans', abacus, lines, load: 5.5, unit: 'j', dayHours: 7 })).toBe('Charge estimée à 5,5 j avec l’abaque « Écrans ».\n- 2 × Petite, Complexe : 2,5 j\n- 1 × Grande, Simple : 3 j');
    expect(estimateText({ title: 'Écrans', abacus, lines, load: 38.5, unit: 'h', dayHours: 7 })).toContain('\nTotal de 5,5 j, compté à 7 h par jour.');
  });
  it('tient toujours dans un commentaire, même au plus long', () => {
    const { sizes, levels, label, unit } = ABACUS_LIMITS;
    const name = (c: string, i: number) => `${c}${i}`.padEnd(label, c);
    const big: Abacus = { kind: 'abacus', unit: 'u'.repeat(unit), note: '', sizes: Array.from({ length: sizes }, (_, i) => name('T', i)), levels: Array.from({ length: levels }, (_, i) => name('C', i)), loads: Array.from({ length: sizes }, () => Array.from({ length: levels }, () => 99_999.99)) };
    const lines = big.sizes.flatMap((_, size) => big.levels.map((__, level) => ({ size, level, count: 9_999 })));
    const text = estimateText({ title: 'X'.repeat(200), abacus: big, lines, load: 1e12, unit: big.unit, dayHours: 7 });
    expect(characterCount(text)).toBeLessThanOrEqual(COMMENT_TEXT_MAX);
    expect(text).toMatch(/… et \d+ autres cases\.$/);
  });
});

describe('saisie de la grille', () => {
  const d = draftOf(abacus);
  it('relit ce qu’elle montre', () => {
    expect(readDraft(d)).toEqual({ ok: true, abacus });
    const big: Abacus = { ...abacus, loads: [[12_345.5, 1], [1, 1]] };
    expect(readDraft(draftOf(big))).toEqual({ ok: true, abacus: big });
  });
  it.each([['1,5', 1.5], ['1.5', 1.5], [' 12 ', 12], ['', null], ['0', undefined], ['-1', undefined], ['1e3', undefined], ['un', undefined], ['1,234', undefined], ['100000', 100_000], ['100001', undefined]])('« %s » se lit %s', (text, read) => {
    expect(readLoad(text)).toBe(read);
  });
  it('dit quelle case ou quel nom corriger', () => {
    const said = (x: ReturnType<typeof readDraft>) => (x.ok ? null : x.problem);
    expect(said(readDraft(filled(d, 1, 0, 'deux')))).toContain('« deux » (Grande, Simple)');
    expect(said(readDraft(renamed(d, 'row', 0, ' ')))).toContain('Une taille n’a pas de nom');
    expect(said(readDraft(renamed(d, 'column', 1, 'simple')))).toContain('Deux complexités s’appellent');
    expect(said(readDraft({ ...d, unit: '' }))).toContain('en quoi les charges sont comptées');
  });
  it('déplace, ajoute et retire une ligne ou une colonne avec ses charges', () => {
    const read = (x: typeof d) => x.cells.map((r, i) => `${x.sizes[i]} ${r.join('/')}`);
    expect(read(moved(d, 'row', 0, 1))).toEqual(['Grande 3/', 'Petite 0,5/1,25']);
    expect([moved(d, 'column', 1, 0).levels, moved(d, 'column', 1, 0).cells]).toEqual([['Complexe', 'Simple'], [['1,25', '0,5'], ['', '3']]]);
    expect(read(added(d, 'row'))).toEqual(['Petite 0,5/1,25', 'Grande 3/', ' /']);
    expect(added(d, 'column').cells).toEqual([['0,5', '1,25', ''], ['3', '', '']]);
    expect(read(removed(d, 'row', 0))).toEqual(['Grande 3/']);
    expect(removed(d, 'column', 0).cells).toEqual([['1,25'], ['']]);
    expect(readDraft(d)).toEqual({ ok: true, abacus });
  });
});

it('la mise à jour d’un espace garde les modèles, leurs versions précédentes et ce qui les garde', () => {
  const db = new SqliteDb(':memory:');
  try {
    workTemplatesMigrations[0]!.up(db);
    // Les autres tables que suit le module des versions (D-738), réduites à ce que ses déclencheurs nomment.
    db.exec('CREATE TABLE project_templates (id, title, content, updated_at, updated_by); CREATE TABLE diagram_templates (id, title, content, updated_at, updated_by); CREATE TABLE message_templates (id, title, subject, body, updated_at, updated_by)');
    templatesMigrations[0]!.up(db);
    const add = (id: string, kind: string) => db.run('INSERT INTO work_templates VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 4)', id, `Nom ${id}`, kind, '{"a":1}', 'equipe', '2027-01-01', 'Alex', '2027-01-02', 'Sacha');
    add('b', 'survey');
    add('a', 'page');
    db.run("UPDATE work_templates SET content = '{\"a\":2}' WHERE id = 'a'");
    const read = () => [db.all('SELECT rowid, * FROM work_templates ORDER BY rowid'), db.all('SELECT * FROM template_versions'), db.all("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name")];
    const before = read();
    expect(() => add('c', 'abacus')).toThrow();
    workTemplatesMigrations[1]!.up(db);
    expect(read()).toEqual(before);
    add('c', 'abacus');
    expect(() => add('d', 'autre')).toThrow();
    db.run("UPDATE work_templates SET content = '{\"a\":3}' WHERE id = 'c'");
    expect(db.all('SELECT template_id FROM template_versions ORDER BY seq')).toEqual([{ template_id: 'a' }, { template_id: 'c' }]);
    db.run("DELETE FROM work_templates WHERE id = 'c'");
    expect(db.all('SELECT template_id FROM template_versions')).toEqual([{ template_id: 'a' }]);
  } finally {
    db.close();
  }
});
