/** Éditeur guidé des formules (UC-11) : squelettes, inférence de type, diagnostics, aperçu. */
import { describe, expect, it } from 'vitest';
import type { Expression, FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import {
  EXPRESSION_KINDS,
  checkExpression,
  expressionKind,
  formulaInputs,
  initialFormula,
  previewFormula,
  resultKind,
  skeleton,
  type ExpressionContext,
} from '../../src/core/studio/expression-editing';
import { simulateMethod } from '../../src/core/studio/simulation';

const FIELDS: FieldDef[] = [
  { key: 'charge', label: 'Charge (j)', type: 'number', min: 0 },
  { key: 'taux', label: 'Taux journalier', type: 'number' },
  { key: 'debut', label: 'Début', type: 'date' },
  { key: 'fin', label: 'Fin', type: 'date' },
  {
    key: 'niveau',
    label: 'Niveau',
    type: 'enum',
    options: [
      { key: 'faible', label: 'Faible' },
      { key: 'fort', label: 'Fort' },
    ],
  },
  { key: 'cout', label: 'Coût', type: 'number' },
];
const ctx = (self = 'cout', fields = FIELDS): ExpressionContext => ({ self: fields.find((f) => f.key === self)!, fields });
const errors = (e: Expression, c = ctx()) => checkExpression(e, c).filter((i) => i.severity === 'error');

describe('squelettes et changement d’opération', () => {
  it('chaque opération produit une expression valide pour le contrat', () => {
    for (const kind of EXPRESSION_KINDS) {
      const formula = skeleton(kind, ctx());
      expect(expressionKind(formula)).toBe(kind);
      const def: MethodDefinition = {
        ...structuredClone(simpleMethod),
        key: 'user.t',
        objectTypes: [{ key: 't', label: 'T', pluralLabel: 'T', refPrefix: 'T', traits: [], fields: FIELDS.map((f) => (f.key === 'cout' ? { ...f, type: kind === 'concat' ? 'text' : f.type, formula } : f)) }],
        workflows: [],
        views: [],
      };
      const v = validateMethodDefinition(def);
      expect(v.issues.filter((i) => !/lookup|correspondance/i.test(i.message)), kind).toEqual([]);
    }
  });
  it('reprend les opérandes existants quand l’opération change', () => {
    const add = skeleton('add', ctx());
    expect(add).toEqual({ op: 'add', args: [{ field: 'charge' }, { field: 'taux' }] });
    expect(skeleton('mul', ctx(), add)).toEqual({ op: 'mul', args: [{ field: 'charge' }, { field: 'taux' }] });
    expect(skeleton('days_between', ctx(), add)).toEqual({ op: 'days_between', from: { field: 'debut' }, to: { field: 'fin' } });
  });
  it('propose une formule initiale adaptée au type du champ', () => {
    expect(expressionKind(initialFormula(ctx()))).toBe('add');
    const dateField: FieldDef = { key: 'relance', label: 'Relance', type: 'date' };
    expect(initialFormula({ self: dateField, fields: [...FIELDS, dateField] })).toEqual({ field: 'debut' });
  });
});

describe('inférence du type de résultat', () => {
  it('déduit nombre, date, texte, et « valeur » quand les branches diffèrent', () => {
    expect(resultKind({ op: 'days_between', from: { field: 'debut' }, to: { field: 'fin' } }, FIELDS)).toBe('number');
    expect(resultKind({ op: 'add_days', date: { field: 'debut' }, days: { value: 3 } }, FIELDS)).toBe('date');
    expect(resultKind({ op: 'concat', args: [{ field: 'charge' }] }, FIELDS)).toBe('text');
    expect(resultKind({ op: 'if', condition: { op: 'filled', field: 'taux' }, then: { value: 1 }, else: { value: 'x' } }, FIELDS)).toBe('any');
    expect(resultKind({ op: 'lookup', field: 'niveau', table: { faible: 1, fort: 3 } }, FIELDS)).toBe('number');
    expect(resultKind({ field: 'title' }, FIELDS)).toBe('text');
  });
});

describe('diagnostics immédiats', () => {
  it('formule cohérente : aucune erreur', () => {
    expect(checkExpression({ op: 'round', arg: { op: 'mul', args: [{ field: 'charge' }, { field: 'taux' }] }, digits: 2 }, ctx())).toEqual([]);
  });
  it('opérande du mauvais type, avec un message compréhensible et situé', () => {
    const e = errors({ op: 'mul', args: [{ field: 'charge' }, { field: 'title' }] });
    expect(e).toEqual([
      { severity: 'error', path: 'args[1]', message: 'L’opérande 2 de « Multiplication » doit être un nombre : « Titre » est un texte.' },
    ]);
    expect(errors({ op: 'days_between', from: { field: 'debut' }, to: { field: 'charge' } })[0]!.message).toContain('La date d’arrivée doit être une date');
  });
  it('auto-référence, champ inconnu, division par zéro', () => {
    expect(errors({ field: 'cout' })[0]!.message).toContain('ne peut pas se calculer à partir de lui-même');
    expect(errors({ field: 'inconnu' })[0]!.message).toContain('Champ inconnu');
    expect(errors({ op: 'div', args: [{ field: 'charge' }, { value: 0 }] })[0]!.message).toContain('Division par zéro');
  });
  it('chantier G : une division par un champ signale un zéro possible, sans bloquer', () => {
    const issues = checkExpression({ op: 'div', args: [{ field: 'taux' }, { field: 'charge' }] }, ctx());
    expect(issues).toEqual([expect.objectContaining({ severity: 'warning', message: expect.stringContaining('Division par zéro possible') })]);
    expect(checkExpression({ op: 'div', args: [{ field: 'taux' }, { value: 2 }] }, ctx())).toEqual([]);
  });
  it('résultat incompatible avec le type du champ calculé', () => {
    expect(errors({ op: 'add_days', date: { field: 'debut' }, days: { value: 2 } })[0]!.message).toBe(
      'Le champ « Coût » attend un nombre, mais la formule donne une date : le résultat serait toujours vide.',
    );
    const enumSelf: FieldDef = { key: 'classe', label: 'Classe', type: 'enum', options: [{ key: 'a', label: 'A' }] };
    const fields = [...FIELDS, enumSelf];
    expect(errors({ op: 'lookup', field: 'niveau', table: { faible: 'a', fort: 'b' } }, { self: enumSelf, fields })[0]!.message).toContain('« b » n’est pas une option');
  });
  it('avertit d’une correspondance incomplète et d’un opérande unique', () => {
    const w = checkExpression({ op: 'lookup', field: 'niveau', table: { faible: 1 } }, ctx());
    expect(w).toEqual([expect.objectContaining({ severity: 'warning', message: expect.stringContaining('« Fort »') })]);
    expect(checkExpression({ op: 'add', args: [{ field: 'charge' }] }, ctx())[0]!.severity).toBe('warning');
    expect(errors({ op: 'lookup', field: 'charge', table: {} })[0]!.message).toContain('n’est pas un champ liste');
  });
  it('la simulation signale les formules incohérentes (règle formula_problem)', () => {
    const def = structuredClone(simpleMethod);
    const duree = def.objectTypes[0]!.fields.find((f) => f.key === 'duree')!;
    expect(simulateMethod(def).findings.filter((f) => f.rule === 'formula_problem')).toEqual([]);
    duree.formula = { op: 'add', args: [{ field: 'debut' }, { value: 1 }] };
    const f = simulateMethod(def).findings.filter((x) => x.rule === 'formula_problem');
    expect(f).toHaveLength(1);
    expect(f[0]!.path).toBe('objectTypes[0].fields[5].formula');
  });
});

describe('aperçu sur des valeurs d’exemple (moteur du noyau)', () => {
  const formula: Expression = { op: 'round', arg: { op: 'mul', args: [{ field: 'charge' }, { field: 'taux' }] }, digits: 2 };
  it('calcule comme à l’enregistrement', () => {
    const p = previewFormula(formula, ctx(), { charge: 2.5, taux: 450.333 });
    expect(p.value).toBe(1125.83);
    expect(p.explanation).toBeNull();
    expect(p.inputs.map((f) => f.key)).toEqual(['charge', 'taux']);
  });
  it('explique un résultat vide', () => {
    expect(previewFormula(formula, ctx(), { charge: 2 }).explanation).toBe('Résultat vide : « Taux journalier » n’est pas renseigné dans l’exemple.');
    expect(previewFormula({ op: 'div', args: [{ field: 'charge' }, { field: 'taux' }] }, ctx(), { charge: 2, taux: 0 }).explanation).toContain('division par zéro');
  });
  it('remonte les entrées d’un champ calculé intermédiaire', () => {
    const fields: FieldDef[] = [...FIELDS.filter((f) => f.key !== 'cout'), { key: 'duree', label: 'Durée', type: 'number', formula: { op: 'days_between', from: { field: 'debut' }, to: { field: 'fin' } } }, { key: 'cout', label: 'Coût', type: 'number' }];
    const c = ctx('cout', fields);
    const f: Expression = { op: 'mul', args: [{ field: 'duree' }, { field: 'taux' }] };
    expect(formulaInputs(f, c).map((x) => x.key)).toEqual(['taux', 'debut', 'fin']);
    expect(previewFormula(f, c, { debut: '2026-01-01', fin: '2026-01-11', taux: 100 }).value).toBe(1000);
  });
});
