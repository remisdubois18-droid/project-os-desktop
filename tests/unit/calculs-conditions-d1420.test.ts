/**
 * D-1420 et D-1421 : les calculs ajoutés aux formules, les refus dits en clair, et les conditions qui comparent un calcul.
 */
import { describe, expect, it } from 'vitest';
import { ConditionSchema, ExpressionSchema, type Condition, type Expression, type FieldDef } from '../../src/core/contracts/method';
import { conditionFields, evaluateCondition } from '../../src/core/domain/conditions';
import { applyFormulas, evaluateExpression } from '../../src/core/domain/expressions';
import { weekdaysBetween } from '../../src/core/domain/weekdays-between';
import { createWorkCalendar, countWorkdays } from '../../src/core/domain/workdays';
import { holidayDates } from '../../src/core/domain/public-holidays';
import { addDays } from '../../src/core/domain/dates';
import { remapCondition } from '../../src/core/packs/remap';
import { describeCondition, fromBuilder, toBuilder } from '../../src/core/studio/condition-builder';
import { goneValues, impossibleReasons, unknownFields } from '../../src/core/studio/condition-analysis';
import { checkExpression, EXPRESSION_KINDS, resultKind, skeleton } from '../../src/core/studio/expression-editing';
import { FORMULA_FUNCTIONS, formulaText, readFormula } from '../../src/core/studio/formula-text';

const options = [{ key: 'opt_1', label: 'Haute' }, { key: 'opt_2', label: 'Élevée' }];
const fields: FieldDef[] = [
  { key: 'resultat', label: 'Résultat', type: 'number' },
  { key: 'cout', label: 'Coût', type: 'number' },
  { key: 'prix', label: 'Prix', type: 'number' },
  { key: 'debut', label: 'Début', type: 'date' },
  { key: 'fin', label: 'Fin', type: 'date' },
  { key: 'fait', label: 'Fait', type: 'boolean' },
  { key: 'priorite', label: 'Priorité', type: 'enum', options },
  { key: 'themes', label: 'Thèmes', type: 'multienum', options },
  { key: 'lieu', label: 'Lieu', type: 'text' },
];
const ctx = { self: fields[0]!, fields };
const values = { cout: -10.25, prix: 3, debut: '2026-05-01', fin: '2026-05-15', fait: true, priorite: 'opt_2', lieu: 'Élan' };
const read = (text: string) => {
  const r = readFormula(text, ctx);
  if (!r.formula) throw new Error(`${text} : ${r.error}`);
  return r.formula;
};
const run = (text: string, over: object = {}) => evaluateExpression(read(text), { ...values, ...over }, 'Mon titre');

describe('D-1420 : calculs ajoutés', () => {
  it.each([
    ['=ABS([Coût])', 10.25],
    ['=ENT(2,7)', 2],
    ['=ENT(-2,1)', -3],
    ['=ENT(1,1*10)', 11],
    ['=ARRONDI.SUP(2,1;0)', 3],
    ['=ARRONDI.SUP(-2,1;0)', -3],
    ['=ARRONDI.SUP(1,231;2)', 1.24],
    ['=ARRONDI.SUP(1,1*100;0)', 110],
    ['=ARRONDI.SUP(0;2)', 0],
    ['=[Prix]^2', 9],
    ['=PUISSANCE([Prix];3)', 27],
    ['=2^3^2', 64],
    ['=-2^2', 4],
    ['=2*3^2', 18],
    ['=9^0,5', 3],
    ['=ANNEE([Fin])', 2026],
    ['=ANNÉE([Fin])-ANNEE(DATE(2020;1;1))', 6],
    ['=MOIS([Fin])', 5],
    ['=GAUCHE([Lieu];2)', 'Él'],
    ['=GAUCHE([Lieu])', 'É'],
    ['=GAUCHE([Titre];3)&"-"&[Prix]', 'Mon-3'],
    ['=NBVAL([Coût];[Lieu];[Priorité];[Thèmes])', 3],
    ['=SIERREUR([Prix]/0;7)', 7],
    ['=SIERREUR([Prix]/2;7)', 1.5],
    ['=SIERREUR([Fin]-[Début];0)', 14],
    ['=NB.JOURS.OUVRES([Début];[Fin])', 8],
    ['=NB.JOURS.OUVRES([Début];[Fin];VRAI)', 11],
    ['=NB.JOURS.OUVRES([Fin];[Début])', -8],
    ['=MIN([Début];[Fin])', '2026-05-01'],
    ['=MAX([Début];[Fin])+1', '2026-05-16'],
    ['=MAX([Début];[Fin])-MIN([Début];[Fin])', 14],
    ['=1 000+1', 1001],
    ['=1 234 567,5+0', 1234567.5],
    ['=12\u00a0500*2', 25000],
    ['=IFERROR(LEFT("abc";2);"")', 'ab'],
    ['=ROUNDUP(POWER(2;0,5);1)', 1.5],
  ])('%s', (text, expected) => {
    expect(run(text)).toBe(expected);
  });

  it('une valeur vide donne un résultat vide, sauf pour compter ou remplacer', () => {
    const none = { cout: null, debut: null, lieu: null, prix: null };
    for (const text of ['=ABS([Coût])', '=ENT([Coût])', '=ARRONDI.SUP([Coût])', '=[Coût]^2', '=ANNEE([Début])', '=GAUCHE([Lieu];2)', '=NB.JOURS.OUVRES([Début];[Fin])', '=MIN([Début];[Fin])']) expect(run(text, none), text).toBeNull();
    expect(run('=NBVAL([Coût];[Lieu];[Fin])', none)).toBe(1);
    expect(run('=SIERREUR([Coût]*2;0)', none)).toBe(0);
  });

  it('un résultat impossible ne s’enregistre pas', () => {
    const self = (formula: Expression): FieldDef[] => fields.map((f) => (f.key === 'resultat' ? { ...f, formula } : f));
    for (const text of ['=(0-8)^0,5', '=0^-1', '=10^9^9^9']) expect(applyFormulas(self(read(text)), values), text).not.toHaveProperty('resultat');
  });

  it('le début d’un choix est celui de son nom, jamais de son nom interne', () => {
    const list = fields.concat({ key: 'sigle', label: 'Sigle', type: 'text', formula: read('=GAUCHE([Priorité];2)&"/"&SIERREUR([Lieu];"?")') });
    expect(applyFormulas(list, values).sigle).toBe('Él/Élan');
    expect(applyFormulas(list, { priorite: 'opt_1' }).sigle).toBe('Ha/?');
  });

  it('les jours de travail sont ceux du calendrier sans réglage', () => {
    const calendar = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: holidayDates });
    for (let n = 0; n < 400; n += 7) {
      const [from, to] = [addDays('2026-01-01', n), addDays('2026-01-01', n + ((n * 13) % 97))];
      expect(weekdaysBetween(from, to), `${from} ${to}`).toBe(countWorkdays(calendar, from, to));
    }
    expect(weekdaysBetween('2026-05-02', '2026-05-03')).toBe(0);
    expect(weekdaysBetween('1998-05-02', '2026-05-03')).toBeNull();
    expect(weekdaysBetween('2000-01-01', '2999-12-31')).toBeGreaterThan(240_000);
  });

  it.each([
    ['="a"+1', 'signe &'],
    ['=[Lieu]*2', '« Lieu » est un texte'],
    ['=[Priorité]+1', 'SI.MULTIPLE'],
    ['=[Fait]+1', 'SI(condition; 1; 0)'],
    ['=([Coût]>2)*3', 'SI(condition; 1; 0)'],
    ['=[Fin]*2', '« Fin » est une date'],
    ['=[Fin]+[Début]', 'Deux dates ne s’additionnent pas'],
    ['=5-[Fin]', 'écrivez la date d’abord'],
    ['=SOMME([Lieu];2)', 'pas un nombre'],
    ['=MIN([Fin];2)', 'ne se comparent pas'],
    ['=ANNEE(2026)', 'demande une date'],
    ['=NB.JOURS.OUVRES([Début];[Fin];3)', 'jours fériés'],
    ['=ABS(1;2)', 'ABS s’écrit'],
    ['=ARRONDI.SUP([Coût]/3,2)', 'point-virgule'],
    ['=12 50', 'Il manque un signe'],
  ])('refuse %s', (text, words) => {
    const r = readFormula(text, ctx);
    expect(r.formula).toBeNull();
    expect(r.error).toContain(words);
  });

  it('chaque fonction proposée se lit et se réécrit', () => {
    const samples: Record<string, string> = {
      ABS: '=ABS([Coût])',
      ENT: '=ENT([Coût])',
      'ARRONDI.SUP': '=ARRONDI.SUP([Coût]; 2)',
      PUISSANCE: '=[Coût]^2',
      ANNEE: '=ANNEE([Fin])',
      MOIS: '=MOIS([Fin])',
      GAUCHE: '=GAUCHE([Lieu]; 2)',
      NBVAL: '=NBVAL([Coût]; [Lieu])',
      SIERREUR: '=SIERREUR([Coût] / [Prix]; 0)',
      'NB.JOURS.OUVRES': '=NB.JOURS.OUVRES([Début]; [Fin]; VRAI)',
    };
    for (const [name, text] of Object.entries(samples)) {
      expect(FORMULA_FUNCTIONS.map((f) => f.name)).toContain(name);
      expect(formulaText(read(text), ctx)).toBe(text);
      expect(ExpressionSchema.safeParse(read(text)).success).toBe(true);
    }
    expect(formulaText(read('=(0-[Coût])^(1+1)'), ctx)).toBe('=(0 - [Coût])^(1 + 1)');
  });

  it('le contrat refuse un nombre de valeurs faux', () => {
    for (const e of [{ op: 'abs', args: [] }, { op: 'abs', args: [{ value: 1 }, { value: 2 }] }, { op: 'pow', args: [{ value: 1 }] }, { op: 'workdays', args: [{ value: 1 }] }]) expect(ExpressionSchema.safeParse(e).success).toBe(false);
  });

  it('chaque calcul des listes donne un départ valable', () => {
    for (const kind of EXPRESSION_KINDS) {
      const e = skeleton(kind, ctx);
      expect(ExpressionSchema.safeParse(e).success, kind).toBe(true);
      const own = checkExpression(e, { ...ctx, self: { ...fields[0]!, type: resultKind(e, fields) === 'date' ? 'date' : resultKind(e, fields) === 'number' ? 'number' : 'text' } });
      expect(own.filter((i) => i.severity === 'error'), kind).toEqual([]);
    }
    const date = { ...ctx, self: { key: 'jour', label: 'Jour', type: 'date' as const } };
    expect(checkExpression(skeleton('max', date), date)).toEqual([]);
    expect(checkExpression({ op: 'year', args: [{ field: 'cout' }] }, ctx)[0]!.message).toContain('doit être une date');
  });
});

describe('D-1421 : conditions sur un calcul', () => {
  const when = (text: string) => {
    const e = read(`=SI(${text};1;0)`);
    if (!('op' in e) || e.op !== 'if') throw new Error(text);
    return e.condition;
  };
  const ok = (text: string, over: object = {}) => evaluateCondition(when(text), { title: 'Mon titre', state: null, fields: { ...values, ...over } }, { fields }).ok;

  it.each([
    ['[Coût]*2>-21', true],
    ['[Coût]*2>10', false],
    ['1000<[Prix]*500', true],
    ['[Fin]-[Début]>=14', true],
    ['[Début]+14=[Fin]', true],
    ['MAX([Début];[Fin])>"10/05/2026"', true],
    ['[Prix]*0,1=0,3', true],
    ['[Prix]*0,1<>0,3', false],
    ['GAUCHE([Lieu];2)="Él"', true],
    ['NBVAL([Priorité];[Thèmes])=1', true],
    ['([Coût]>2)=FAUX', true],
    ['[Prix]>[Coût]*2', true],
  ])('%s', (text, expected) => {
    expect(ok(text)).toBe(expected);
  });

  it('un calcul qui ne donne rien ne remplit jamais la condition', () => {
    for (const sign of ['=', '<>', '>', '<', '>=', '<=']) {
      expect(ok(`[Coût]*2${sign}5`, { cout: null })).toBe(false);
      expect(ok(`[Prix]/[Coût]${sign}5`, { cout: 0 })).toBe(false);
    }
    expect(ok('SIERREUR([Coût]*2;0)=0', { cout: null })).toBe(true);
  });

  it.each([
    ['1>2', 'ne lit aucun champ'],
    ['[Coût]*2=""', 'SIERREUR'],
    ['[Coût]*2="dix"', 'jamais remplie'],
    ['GAUCHE([Priorité];1)="H"', '« Priorité » ne se compare que seul'],
    ['([Coût]>2)>VRAI', '= ou <>'],
    ['[Fin]+1="demain"', 'n’est pas une date'],
  ])('refuse %s', (text, words) => {
    expect(readFormula(`=SI(${text};1;0)`, ctx).error).toContain(words);
  });

  it('s’écrit, se relit, se décrit et suit un champ renommé', () => {
    const c = when('[Coût]*[Prix]>1 000');
    expect(ConditionSchema.safeParse(c).success).toBe(true);
    expect(formulaText({ op: 'if', condition: c, then: { value: 1 }, else: { value: 0 } }, ctx)).toBe('=SI([Coût] * [Prix]>1000; 1; 0)');
    expect(describeCondition(c, { fields })).toBe('(Coût × Prix) est supérieur à 1000');
    expect(conditionFields(remapCondition(c, new Map([['cout', 'montant']])))).toEqual(['montant', 'prix']);
    expect(evaluateCondition(c, { title: '', state: null, fields: values }, { fields }).reasons).toEqual(['Le calcul « (Coût × Prix) » doit être supérieur à « 1000 ».']);
    expect(evaluateCondition({ ...c, message: 'Trop peu.' } as Condition, { title: '', state: null, fields: values }).reasons).toEqual(['Trop peu.']);
    expect(fromBuilder(toBuilder([c])!)).toEqual([c]);
  });

  it('un champ comparé simplement garde la règle d’avant', () => {
    const simple: Condition = { op: 'compare', left: { field: 'cout' }, sign: 'neq', right: { value: 4 } };
    const subject = { title: '', state: null, fields: {} };
    expect(evaluateCondition(simple, subject).ok).toBe(evaluateCondition({ op: 'neq', field: 'cout', value: 4 }, subject).ok);
    expect(evaluateCondition({ op: 'compare', left: { value: 4 }, sign: 'gt', right: { field: 'prix' } }, { ...subject, fields: values }).ok).toBe(true);
  });

  it('un champ disparu se signale', () => {
    const c: Condition = { op: 'compare', left: { op: 'mul', args: [{ field: 'cout' }, { field: 'parti' }] }, sign: 'gt', right: { value: 1 } };
    expect(unknownFields(c, fields)).toEqual(['parti']);
    expect(impossibleReasons([c], { typeLabel: 'Action', fields, states: [], fromState: null })[0]).toContain('« parti »');
  });
});

describe('relecture du chantier', () => {
  it('SIERREUR prévoit la division par zéro : rien n’est signalé dedans, tout l’est ailleurs', () => {
    const said = (text: string) => checkExpression(read(text), ctx).map((i) => i.message).join(' ');
    expect(said('=SIERREUR([Coût]/[Prix];0)')).toBe('');
    expect(said('=SIERREUR(1+[Coût]/0;0)')).toBe('');
    expect(said('=SIERREUR([Coût];[Coût]/[Prix])')).toContain('Division par zéro possible');
    expect(said('=SIERREUR([Coût]/[Prix];0)+[Coût]/0')).toContain('Division par zéro : le résultat');
  });
  it('MIN et MAX lisent "31/12/2026" comme une date en face d’une date', () => {
    expect(run('=MIN([Début];"31/12/2026")')).toBe('2026-05-01');
    expect(run('=MAX("31/12/2026";[Début])')).toBe('2026-12-31');
    expect(readFormula('=MIN([Coût];"31/12/2026")', ctx).error).toContain('est un texte, pas un nombre');
  });
  it('une date, un nombre ou une case dans un texte ne se comparent pas : le texte gardé n’est pas celui qui se lit', () => {
    for (const text of ['GAUCHE([Début];2)="04"', '[Début]&""="04/05/2026"', 'CONCAT([Coût];" €")="1234,5 €"', 'CONCAT("x";[Fait])="xOui"', 'SIERREUR(CONCAT("x";[Prix]);"")="x3"']) {
      expect(readFormula(`=SI(${text};1;0)`, ctx).error, text).toContain('comparez le champ lui-même');
    }
    expect(run('=SI(CONCAT([Lieu];" 2")="Élan 2";1;0)')).toBe(1);
  });
  it('un choix retiré, cité dans le « Si » d’un calcul comparé, est signalé', () => {
    const c: Condition = { op: 'compare', sign: 'gt', left: { op: 'if', condition: { op: 'eq', field: 'priorite', value: 'partie' }, then: { value: 1 }, else: { value: 0 } }, right: { value: 0 } };
    expect(goneValues(c, { fields, states: [] }).map((g) => g.value)).toEqual(['partie']);
  });
});
