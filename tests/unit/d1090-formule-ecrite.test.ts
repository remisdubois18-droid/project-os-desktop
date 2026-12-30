/**
 * D-1090 : une formule écrite comme dans un tableur. Lecture, refus dits en clair, et accord avec le calcul enregistré : un texte écrit par
 * l'application, relu, donne le même résultat sur des valeurs tirées au hasard (tirage fixe).
 */
import { describe, expect, it } from 'vitest';
import type { Condition, Expression, FieldDef } from '../../src/core/contracts/method';
import { evaluateExpression } from '../../src/core/domain/expressions';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { fieldName, formulaHints, formulaText, readFormula } from '../../src/core/studio/formula-text';

const options = [{ key: 'faible', label: 'Faible' }, { key: 'forte', label: 'Forte "++"' }];
const fields: FieldDef[] = [
  { key: 'resultat', label: 'Résultat', type: 'number' },
  { key: 'cout', label: 'Coût', type: 'number' },
  { key: 'quantite', label: 'Quantité prévue', type: 'number' },
  { key: 'debut', label: 'Début', type: 'date' },
  { key: 'fin', label: 'Fin', type: 'date' },
  { key: 'fait', label: 'Fait', type: 'boolean' },
  { key: 'niveau', label: 'Niveau', type: 'enum', options },
  { key: 'lieu', label: 'Lieu', type: 'text' },
  { key: 'double_1', label: 'Double', type: 'number' },
  { key: 'double_2', label: 'Double', type: 'number' },
];
const ctx = { self: fields[0]!, fields };
const read = (text: string, c = ctx) => {
  const r = readFormula(text, c);
  if (!r.formula) throw new Error(`${text} : ${r.error}`);
  return r.formula;
};
const values = { cout: 10, quantite: 3, debut: '2026-01-10', fin: '2026-01-15', fait: true, niveau: 'forte', double_1: 1, double_2: 2 };
const run = (text: string, over: object = {}) => evaluateExpression(read(text), { ...values, ...over }, 'Mon titre');

describe('D-1090 : lire une formule', () => {
  it.each([
    ['=[Coût]*[Quantité prévue]', 30],
    ['1,5 + 2 * 3', 7.5],
    ['=(1+2)*3-4/2', 7],
    ['=-[Coût]+1', -9],
    ['=[coût]*10%', 1],
    ['=10-3-2', 5],
    ['=10-(3-2)', 9],
    ['=SOMME(1;2;[Coût])', 13],
    ['=MOYENNE([Coût];[Quantité prévue];2)', 5],
    ['=ARRONDI([Coût]/[Quantité prévue];2)', 3.33],
    ['=MIN(4;2)+MAX(4;2)', 6],
    ['=[Fin]-[Début]', 5],
    ['=JOURS([Fin];[Début])', 5],
    ['=[Début]+5', '2026-01-15'],
    ['=[Fin]-5', '2026-01-10'],
    ['=DATE(2026;12;31)', '2026-12-31'],
    ['=SI([Coût]>5;"cher";"non")', 'cher'],
    ['=SI(5<[Coût];1;0)', 1],
    ['=SI([Fait];1;0)', 1],
    ['=SI(ET([Coût]>=10;NON(ESTVIDE([Lieu])));1;0)', 0],
    ['=SI([Lieu]="";1;0)', 1],
    ['=SI([Fin]>"10/01/2026";1;0)', 1],
    ['=SI([Fin]>[Début];1;0)', 1],
    ['=SI([Niveau]="forte ""++""";1;0)', 1],
    ['=SI.MULTIPLE([Niveau];"Faible";1;"Forte ""++""";3;0)', 3],
    ['=SIVIDE([Lieu];"ailleurs")', 'ailleurs'],
    ['=[Titre]&" : "&[Coût]', 'Mon titre : 10'],
    ['=[double_1]+[double_2]', 3],
    ['=[Fin]>[Début]', true],
    ['=IF([cout]=10; 1; 0)', 1],
    ['Cout*2', 20],
    ['=SOMME(1,5; 2)', 3.5],
  ])('%s', (text, expected) => {
    expect(run(text)).toBe(expected);
  });

  it.each([
    ['', 'Écrivez une formule'],
    ['=[Coût', 'jamais refermé'],
    ['="abc', 'jamais refermé'],
    ['=[Prix]', 'Aucun champ ne s’appelle « Prix »'],
    ['=[Double]', '[double_1] ou [double_2]'],
    ['=(1+2', 'parenthèse fermante'],
    ['=1+2)', 'sans avoir été ouverte'],
    ['=1+', 's’arrête trop tôt'],
    ['=1 2', 'Il manque un signe'],
    ['=RECHERCHEV(1)', 'n’existe pas'],
    ['=AUJOURDHUI()', 'date du jour'],
    ['=SI(1;2;3)', 'Il faut une condition'],
    ['=SI([Niveau]="Moyenne";1;0)', 'n’est pas un choix'],
    ['=SI([Fin]>"demain";1;0)', 'n’est pas une date'],
    ['=SI([Coût]="dix";1;0)', 'sans guillemets'],
    ['=SI.MULTIPLE([Coût];1;2)', 'Liste (un choix)'],
    ['=ARRONDI(1;9)', 'de 0 à 6'],
    ['=DATE(2026;2;30)', 'n’existe pas'],
    ['=1#2', '« # »'],
    [`=${'('.repeat(3000)}1`, 'trop de parenthèses'],
    [`=${'-'.repeat(3000)}1`, 'trop de parenthèses'],
  ])('refuse %s', (text, words) => {
    const r = readFormula(text, ctx);
    expect(r.formula).toBeNull();
    expect(r.error).toContain(words);
  });

  it('un choix du champ calculé s’écrit par son nom', () => {
    const self: FieldDef = { key: 'suite', label: 'Suite', type: 'enum', options };
    const c = { self, fields: [...fields, self] };
    const f = read('=SI([Coût]>5;"Faible";"Forte ""++""")', c);
    expect(f).toMatchObject({ then: { value: 'faible' }, else: { value: 'forte' } });
    expect(formulaText(f, c)).toBe('=SI([Coût]>5; "Faible"; "Forte ""++""")');
  });
});

/** Tirage reproductible. */
function draw(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return (s >> 8) % n;
  };
}

describe('D-1090 : écrire puis relire', () => {
  it('donne le même calcul, et le même texte', () => {
    const r = draw(29);
    const number = (d: number): Expression => {
      const args = () => Array.from({ length: 2 + r(2) }, () => number(d - 1));
      switch (d <= 0 ? r(3) : r(20)) {
        case 0:
          return { field: ['cout', 'quantite', 'double_1'][r(3)]! };
        case 1:
          return { value: (r(400) - 200) / 8 };
        case 2:
          return { value: r(9) };
        case 3:
          return { op: 'add', args: args() };
        case 4:
          return { op: 'sub', args: args() };
        case 5:
          return { op: 'mul', args: args() };
        case 6:
          return { op: 'div', args: args() };
        case 7:
          return { op: r(2) ? 'min' : 'max', args: args() };
        case 8:
          return { op: 'round', arg: number(d - 1), digits: r(7) };
        case 9:
          return { op: 'days_between', from: date(d - 1), to: date(d - 1) };
        case 10:
          return { op: 'if', condition: condition(d - 1), then: number(d - 1), else: number(d - 1) };
        case 11:
          return { op: 'coalesce', args: args() };
        case 12:
          return { op: 'if_error', args: [number(d - 1), number(d - 1)] };
        case 13:
          return { op: r(2) ? 'abs' : 'floor', args: [number(d - 1)] };
        case 14:
          return { op: 'round_up', args: [number(d - 1), { value: r(7) }] };
        case 15:
          return { op: 'pow', args: [number(d - 1), r(2) ? { value: r(4) } : number(0)] };
        case 16:
          return { op: r(2) ? 'year' : 'month', args: [date(d - 1)] };
        case 17:
          return { op: 'count_filled', args: [{ field: 'lieu' }, date(0), number(d - 1)] };
        case 18:
          return { op: 'workdays', args: [date(d - 1), date(d - 1), ...(r(2) ? [{ value: true }] : [])] };
        default:
          return { op: 'lookup', field: 'niveau', table: { faible: r(5), forte: -r(5) }, ...(r(2) && { default: r(9) }) };
      }
    };
    const date = (d: number): Expression => (d <= 0 || r(2) ? (r(3) ? { field: r(2) ? 'debut' : 'fin' } : { value: '2026-02-28' }) : { op: 'add_days', date: date(d - 1), days: number(0) });
    const condition = (d: number): Condition => {
      const op = (['eq', 'neq', 'gt', 'gte', 'lt', 'lte'] as const)[r(6)]!;
      switch (d <= 0 ? r(5) : r(9)) {
        case 0:
          return { op, field: 'cout', value: r(20) - 5 };
        case 1:
          return { op, field: 'fin', otherField: 'debut' };
        case 2:
          return { op: 'filled', field: 'lieu' };
        case 3:
          return { op: 'in', field: 'niveau', values: ['faible', 'forte'].slice(r(2)) };
        case 4:
          return { op, field: 'debut', value: '2026-01-12' };
        case 5:
          return { op: 'all', conditions: [condition(d - 1), condition(d - 1)] };
        case 6:
          return { op: 'any', conditions: [condition(d - 1), condition(d - 1)] };
        case 7:
          return { op: 'compare', left: { op: 'sub', args: [{ field: 'cout' }, number(d - 1)] }, sign: op, right: number(0) };
        default:
          return { op: 'not', condition: condition(d - 1) };
      }
    };
    let filled = 0;
    for (let n = 0; n < 4000; n += 1) {
      const e = number(4);
      const text = formulaText(e, ctx);
      if (text === null) throw new Error(`Non écrite : ${JSON.stringify(e)}`);
      const again = read(text);
      expect(formulaText(again, ctx)).toBe(text);
      for (let k = 0; k < 3; k += 1) {
        const v = { cout: r(30) - 5, quantite: r(7), double_1: r(5) / 4, debut: '2026-01-10', fin: `2026-01-1${r(9)}`, niveau: ['faible', 'forte'][r(2)]!, ...(r(2) && { lieu: 'Hall' }) };
        const [a, b] = [evaluateExpression(e, v), evaluateExpression(again, v)];
        if (a !== null) filled += 1;
        if (typeof a === 'number' && typeof b === 'number' && Number.isFinite(a)) expect(Math.abs(a - b), text).toBeLessThanOrEqual(Math.abs(a) * 1e-9);
        else expect(b, text).toBe(a);
      }
    }
    expect(filled).toBeGreaterThan(5000);
  });

  it('écrit toutes les formules des méthodes fournies', () => {
    let count = 0;
    for (const { definition: m } of METHOD_LIBRARY) {
      for (const list of [m.projectFields, ...m.objectTypes.map((t) => t.fields)]) {
        for (const self of list.filter((f) => f.formula)) {
          const c = { self, fields: list };
          const text = formulaText(self.formula!, c);
          expect(text, `${m.name}, ${self.label}`).not.toBeNull();
          expect(formulaText(read(text!, c), c)).toBe(text);
          count += 1;
        }
      }
    }
    expect(count).toBeGreaterThan(20);
  });

  it('une condition sur des éléments liés reste aux listes', () => {
    expect(formulaText({ op: 'if', condition: { op: 'linked', typeKey: 'x', via: { link: 'relates' }, require: 'none' }, then: { value: 1 }, else: { value: 0 } }, ctx)).toBeNull();
    expect(formulaText({ field: 'absent' }, ctx)).toBeNull();
  });

  it('une virgule entre deux valeurs est refusée, jamais prise pour une décimale en silence', () => {
    for (const text of ['=ARRONDI([Coût]/3,2)', '=SOMME(1,2,3)', '=SOMME(1,2)', '=SOMME([Coût],[Coût])', '=IF([cout]=10, 1, 0)']) expect(readFormula(text, ctx).error, text).toContain('point-virgule');
    expect(run('=ARRONDI([Coût]/3,2;2)')).toBe(3.13);
    expect(run('=SOMME([Coût];1,5)')).toBe(11.5);
  });

  it('« rien » se relit « rien », jamais un texte vide', () => {
    const self: FieldDef = { key: 'jour', label: 'Jour', type: 'date' };
    const c = { self, fields: [...fields, self] };
    const two = read('=SI([Fin]>[Début];[Fin])', c);
    expect(formulaText(two, c)).toBe('=SI([Fin]>[Début]; [Fin])');
    expect(read('=SI([Fin]>[Début];[Fin];"")', c)).toEqual(two);
    const plus = read('=SI([Fin]>[Début];[Fin])+3', c);
    expect(evaluateExpression(read(formulaText(plus, c)!, c), values)).toBe('2026-01-18');
    expect(formulaText(read('=SI([Fait];VIDE;1)'), ctx)).toBe('=SI([Fait]=VRAI; VIDE; 1)');
  });

  it('une comparaison qui ne peut pas être vraie est refusée', () => {
    expect(readFormula('=SI([Lieu]=3;1;0)', ctx).error).toContain('entre guillemets');
    expect(readFormula('=SI([Niveau]>"Faible";1;0)', ctx).error).toContain('= ou <>');
  });

  it('noms et propositions', () => {
    expect([fieldName('quantite', fields), fieldName('double_1', fields), fieldName('title', fields)]).toEqual(['[Quantité prévue]', '[double_1]', '[Titre]']);
    expect(formulaHints('=[qua', 5, ctx)).toMatchObject({ from: 1, hints: [{ insert: '[Quantité prévue]' }] });
    expect(formulaHints('=2*arr', 6, ctx)).toMatchObject({ from: 3, hints: [{ insert: 'ARRONDI()', back: 1 }, { insert: 'ARRONDI.SUP()', back: 1 }] });
    expect(formulaHints('="qua', 5, ctx).hints).toEqual([]);
  });
});
