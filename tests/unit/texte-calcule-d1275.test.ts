/** Un texte calculé s'écrit comme à l'écran (D-1275) : jamais une valeur interne, jamais « NaN ». */
import { describe, expect, it } from 'vitest';
import { recomputed } from '../../src/backend/modules/core/recompute';
import type { Expression, FieldDef } from '../../src/core/contracts/method';
import { applyFormulas } from '../../src/core/domain/expressions';
import { displayValue } from '../../src/core/domain/fields';
import { previewFormula } from '../../src/core/studio/expression-editing';

const options = [
  { key: 'opt_1', label: 'Très haute' },
  { key: 'opt_2', label: 'Basse' },
];
const FIELDS: FieldDef[] = [
  { key: 'niveau', label: 'Niveau', type: 'enum', options },
  { key: 'equipes', label: 'Équipes', type: 'multienum', options: [{ key: 'eq_a', label: 'Équipe A' }, { key: 'eq_b', label: 'Équipe B' }] },
  { key: 'debut', label: 'Début', type: 'date' },
  { key: 'urgent', label: 'Urgent', type: 'boolean' },
  { key: 'montant', label: 'Montant', type: 'number', format: 'amount' },
  { key: 'part', label: 'Part', type: 'number', format: 'percent' },
  { key: 'numero', label: 'Numéro', type: 'number' },
  { key: 'zero', label: 'Zéro', type: 'number' },
  { key: 'note', label: 'Note', type: 'text' },
  { key: 'piece', label: 'Pièce', type: 'file' },
];
const SAMPLE = { niveau: 'opt_1', equipes: ['eq_a', 'eq_b'], debut: '2027-01-04', urgent: true, montant: 1234.5, part: 40, numero: 12345, zero: 0, note: '2027-01-04' };
const field = (key: string): Expression => ({ field: key });
const join = (...args: (string | Expression)[]): Expression => ({ op: 'concat', args: args.map((a) => (typeof a === 'string' ? { value: a } : a)) });
const text = (formula: Expression, type: 'text' | 'longtext' = 'text', values: Record<string, unknown> = SAMPLE) =>
  applyFormulas([...FIELDS, { key: 'phrase', label: 'Phrase', type, formula }], values as never, 'Dossier').phrase;
/** Espaces insécables ramenés à l'espace, pour lire les attendus. */
const plain = (v: unknown) => String(v).replace(/[\u00a0\u202f]/g, ' ');

describe('texte calculé (D-1275)', () => {
  it('écrit le nom du choix, la date, Oui ou Non, et la virgule', () => {
    const phrase = text(join('Priorité ', field('niveau'), ' le ', field('debut'), ' : ', field('montant'), ' €, urgent : ', field('urgent'), ', ', field('title')));
    expect(plain(phrase)).toBe('Priorité Très haute le 04/01/2027 : 1 234,50 €, urgent : Oui, Dossier');
    expect(text(field('equipes'))).toBe('Équipe A, Équipe B');
    expect(text(field('urgent'), 'longtext', { urgent: false })).toBe('Non');
  });

  it('un nombre garde ses chiffres sans son unité ; un numéro n’est pas découpé', () => {
    expect(text(join(field('part'), ' %'))).toBe('40 %');
    expect(text(join('LOT-', field('numero')))).toBe('LOT-12345');
    expect(text({ op: 'div', args: [{ value: 1 }, { value: 3 }] })).toBe('0,33');
    expect(text({ op: 'round', digits: 3, arg: { value: 1.23456 } })).toBe('1,235');
  });

  it('suit les valeurs rendues par une condition, un remplacement ou un calcul de date', () => {
    expect(text({ op: 'if', condition: { op: 'eq', field: 'niveau', value: 'opt_1' }, then: field('niveau'), else: { value: 'non' } })).toBe('Très haute');
    expect(text({ op: 'coalesce', args: [field('absent'), field('debut')] })).toBe('04/01/2027');
    expect(text({ op: 'add_days', date: field('debut'), days: { value: 28 } })).toBe('01/02/2027');
    expect(text({ value: '2027-02-01' })).toBe('01/02/2027');
    expect(text({ op: 'lookup', field: 'niveau', table: { opt_1: 1.5 } })).toBe('1,5');
  });

  it('laisse vide ce qui ne se calcule pas', () => {
    const impossible: Expression = { op: 'div', args: [field('numero'), field('zero')] };
    expect(text(impossible)).toBeUndefined();
    expect(text(join('Part : ', impossible))).toBe('Part : ');
    expect(text({ op: 'coalesce', args: [impossible, { value: 'à voir' }] })).toBe('à voir');
    expect(text(join(field('absent'), field('piece')))).toBeUndefined();
  });

  it('un texte saisi reste tel quel, et un choix calculé garde sa clé', () => {
    expect(text(field('note'))).toBe('2027-01-04');
    const def: FieldDef = { key: 'choix', label: 'Choix', type: 'enum', options, formula: field('niveau') };
    expect(applyFormulas([...FIELDS, def], SAMPLE).choix).toBe('opt_1');
  });

  it('un texte bâti sur un autre calcul l’écrit comme sa fiche le montre', () => {
    const total: FieldDef = { key: 'total', label: 'Total', type: 'number', format: 'amount', formula: { op: 'div', args: [field('montant'), { value: 7 }] } };
    const phrase: FieldDef = { key: 'phrase', label: 'Phrase', type: 'text', formula: join(field('total'), ' €') };
    const out = applyFormulas([...FIELDS, phrase, total], SAMPLE);
    expect(plain(out.phrase)).toBe(plain(displayValue(total, out.total)));
  });

  it('un calcul qui lit un texte calculé lit toujours sa valeur exacte, à l’ouverture comme à la saisie', () => {
    const defs: FieldDef[] = [
      ...FIELDS,
      { key: 'code', label: 'Code', type: 'text', formula: field('niveau') },
      { key: 'depart', label: 'Départ', type: 'text', formula: { op: 'coalesce', args: [field('debut'), { value: 'à fixer' }] } },
      { key: 'alerte', label: 'Alerte', type: 'boolean', formula: { op: 'if', condition: { op: 'eq', field: 'code', value: 'opt_1' }, then: { value: true }, else: { value: false } } },
      { key: 'fin', label: 'Fin', type: 'date', formula: { op: 'add_days', date: field('depart'), days: { value: 10 } } },
      { key: 'copie', label: 'Copie', type: 'enum', options, formula: field('code') },
      { key: 'phrase', label: 'Phrase', type: 'text', formula: join({ op: 'if', condition: { op: 'eq', field: 'code', value: 'opt_1' }, then: field('code'), else: { value: 'autre' } }, ' dès le ', field('depart')) },
    ];
    const exact = { alerte: true, fin: '2027-01-14', copie: 'opt_1' };
    const out = applyFormulas(defs, SAMPLE, 'Dossier');
    expect(out).toEqual({ ...SAMPLE, ...exact, code: 'Très haute', depart: '04/01/2027', phrase: 'Très haute dès le 04/01/2027' });
    // Ce que la 0.10.10 avait enregistré, puis une modification.
    const before = { ...SAMPLE, ...exact, code: 'opt_1', depart: '2027-01-04', phrase: 'opt_1 dès le 2027-01-04' };
    expect(recomputed(defs, before, 'Dossier')).toEqual(out);
    expect(applyFormulas(defs, out, 'Autre titre')).toEqual(out);
  });

  it('un texte trop long par les noms de ses choix est coupé ; trop long de toute façon, il reste tel quel et sera refusé', () => {
    const many = Array.from({ length: 30 }, (_, k) => ({ key: `opt_${k}`, label: `Un choix au nom assez long ${k}` }));
    const defs: FieldDef[] = [{ key: 'choix', label: 'Choix', type: 'multienum', options: many }, { key: 'note', label: 'Note', type: 'longtext' }, { key: 'phrase', label: 'Phrase', type: 'text', formula: field('choix') }];
    const cut = String(applyFormulas(defs, { choix: many.map((o) => o.key) }).phrase);
    expect(cut).toHaveLength(500);
    expect(cut).toMatch(/^Un choix au nom assez long 0, .*…$/);
    const copy: FieldDef[] = [...defs.slice(0, 2), { ...defs[2]!, formula: field('note') }];
    expect(String(applyFormulas(copy, { note: 'x'.repeat(501) }).phrase)).toHaveLength(501);
  });

  it('l’exemple du Studio donne le même texte que l’enregistrement', () => {
    const formula = join(field('niveau'), ' ', field('debut'));
    const self: FieldDef = { key: 'phrase', label: 'Phrase', type: 'text' };
    const preview = previewFormula(formula, { self, fields: [...FIELDS, self] }, SAMPLE);
    expect(preview.display).toBe('Très haute 04/01/2027');
    expect(preview.value).toBe(text(formula));
  });

  it('refait les textes déjà enregistrés, et efface un « NaN » écrit autrefois', () => {
    const defs: FieldDef[] = [
      ...FIELDS,
      { key: 'phrase', label: 'Phrase', type: 'text', formula: join('Niveau ', field('niveau')) },
      { key: 'part_calculee', label: 'Part calculée', type: 'text', formula: { op: 'div', args: [field('numero'), field('zero')] } },
      { key: 'deux_parts', label: 'Deux parts', type: 'text', formula: join({ op: 'div', args: [field('numero'), field('zero')] }, { op: 'div', args: [field('part'), field('zero')] }) },
    ];
    const before = { ...SAMPLE, phrase: 'Niveau opt_1', part_calculee: 'NaN', deux_parts: 'NaNNaN' };
    const after = recomputed(defs, before, 'Dossier')!;
    expect(after).toEqual({ ...SAMPLE, phrase: 'Niveau Très haute' });
    expect(recomputed(defs, after, 'Dossier')).toBeNull();
  });
});
