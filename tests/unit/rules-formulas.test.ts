import { describe, expect, it } from 'vitest';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { evaluateCondition } from '../../src/core/domain/conditions';
import { applyFormulas, evaluateExpression, formulaOrder } from '../../src/core/domain/expressions';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { evaluateRules } from '../../src/core/domain/rules';
import { checkTransition, transitionOptions } from '../../src/core/domain/workflow';
import { blankMethod, simpleMethod } from '../../src/core/methods/builtin';

describe('expressions de calcul (UC-11)', () => {
  const v = { a: 2, b: 3, d1: '2026-10-01', d2: '2026-10-11', p: 'forte', t: 'x' };
  it('arithmétique, dates, conditions, correspondances', () => {
    expect(evaluateExpression({ op: 'add', args: [{ field: 'a' }, { field: 'b' }, { value: 1 }] }, v)).toBe(6);
    expect(evaluateExpression({ op: 'div', args: [{ field: 'b' }, { field: 'a' }] }, v)).toBe(1.5);
    expect(evaluateExpression({ op: 'round', arg: { op: 'div', args: [{ value: 10 }, { value: 3 }] }, digits: 2 }, v)).toBe(3.33);
    expect(evaluateExpression({ op: 'days_between', from: { field: 'd1' }, to: { field: 'd2' } }, v)).toBe(10);
    expect(evaluateExpression({ op: 'add_days', date: { field: 'd1' }, days: { value: 31 } }, v)).toBe('2026-11-01');
    expect(evaluateExpression({ op: 'lookup', field: 'p', table: { faible: 1, forte: 3 } }, v)).toBe(3);
    expect(evaluateExpression({ op: 'lookup', field: 'absent', table: { faible: 1 }, default: 0 }, v)).toBe(0);
    expect(evaluateExpression({ op: 'if', condition: { op: 'gt', field: 'a', value: 1 }, then: { value: 'oui' }, else: { value: 'non' } }, v)).toBe('oui');
    expect(evaluateExpression({ op: 'concat', args: [{ field: 't' }, { value: '-' }, { field: 'a' }] }, v)).toBe('x-2');
  });
  it('propage le vide sans inventer de valeur', () => {
    expect(evaluateExpression({ op: 'add', args: [{ field: 'a' }, { field: 'absent' }] }, v)).toBeNull();
    expect(evaluateExpression({ op: 'days_between', from: { field: 'd1' }, to: { field: 'absent' } }, v)).toBeNull();
    expect(evaluateExpression({ op: 'coalesce', args: [{ field: 'absent' }, { value: 5 }] }, v)).toBe(5);
    expect(Number.isNaN(evaluateExpression({ op: 'div', args: [{ value: 1 }, { value: 0 }] }, v))).toBe(true);
  });
  it('calcule dans l’ordre des dépendances et détecte les cycles', () => {
    const fields: FieldDef[] = [
      { key: 'total', label: 'Total', type: 'number', formula: { op: 'mul', args: [{ field: 'sous_total' }, { value: 2 }] } },
      { key: 'sous_total', label: 'Sous-total', type: 'number', formula: { op: 'add', args: [{ field: 'a' }, { value: 1 }] } },
      { key: 'a', label: 'A', type: 'number' },
    ];
    expect(applyFormulas(fields, { a: 4 })).toEqual({ a: 4, sous_total: 5, total: 10 });
    expect(applyFormulas(fields, {})).toEqual({});
    const cyclic: FieldDef[] = [
      { key: 'x', label: 'X', type: 'number', formula: { field: 'y' } },
      { key: 'y', label: 'Y', type: 'number', formula: { field: 'x' } },
    ];
    expect(formulaOrder(cyclic).cycle).toEqual(['x', 'y', 'x']);
  });
  it('convertit le résultat au type du champ', () => {
    const fields: FieldDef[] = [
      { key: 'niveau', label: 'Niveau', type: 'enum', options: [{ key: 'haut', label: 'Haut' }], formula: { value: 'inconnu' } },
      { key: 'n', label: 'N', type: 'number', formula: { value: 'texte' } },
    ];
    expect(applyFormulas(fields, {})).toEqual({});
  });
});

describe('comparaison entre champs et contrôles', () => {
  const action = simpleMethod.objectTypes.find((t) => t.key === 'action')!;
  it('compare deux champs ; faux si l’un est vide', () => {
    const c = { op: 'gte' as const, field: 'echeance', otherField: 'debut' };
    expect(evaluateCondition(c, { title: '', state: null, fields: { debut: '2026-10-01', echeance: '2026-10-02' } }).ok).toBe(true);
    const r = evaluateCondition(c, { title: '', state: null, fields: { debut: '2026-10-03', echeance: '2026-10-02' } }, { fields: action.fields });
    expect(r).toEqual({ ok: false, reasons: ['« Échéance » doit être supérieur ou égal à « Début ».'] });
    expect(evaluateCondition(c, { title: '', state: null, fields: { echeance: '2026-10-02' } }).ok).toBe(false);
  });
  it('sépare contrôles bloquants et alertes', () => {
    const r = evaluateRules(action, { title: 't', state: 'en_cours', fields: { debut: '2026-10-05', echeance: '2026-10-01' } });
    expect(r.errors.map((e) => e.message)).toEqual(['L’échéance ne peut pas précéder la date de début.']);
    expect(r.warnings.map((e) => e.message)).toEqual(['Une action en cours ou bloquée devrait avoir un responsable.']);
    expect(evaluateRules(action, { title: 't', state: 'a_faire', fields: { debut: '2026-10-01' } })).toEqual({ errors: [], warnings: [] });
  });
});

describe('dérogations', () => {
  const wf = {
    key: 'w',
    label: 'W',
    initial: 'a',
    states: [
      { key: 'a', label: 'A', category: 'todo' as const },
      { key: 'b', label: 'B', category: 'done' as const },
      { key: 'c', label: 'C', category: 'done' as const },
    ],
    transitions: [
      { from: ['a'], to: 'b', conditions: [{ op: 'filled' as const, field: 'x' }], derogable: true },
      { from: ['a'], to: 'c', conditions: [{ op: 'filled' as const, field: 'x' }] },
    ],
  };
  it('signale une transition bloquée mais dérogeable', () => {
    const s = { title: 't', state: 'a', fields: {} };
    expect(checkTransition(wf, s, 'b')).toMatchObject({ allowed: false, derogable: true });
    expect(checkTransition(wf, s, 'c')).toMatchObject({ allowed: false, derogable: false });
    expect(transitionOptions(wf, s).map((o) => [o.to, o.allowed, o.derogable])).toEqual([
      ['b', false, true],
      ['c', false, false],
    ]);
  });
});

describe('validation des méthodes : formules et contrôles', () => {
  const base = (): MethodDefinition => structuredClone(blankMethod);
  const withType = (t: Partial<ObjectTypeDef>) => {
    const def = base();
    Object.assign(def.objectTypes[0]!, t);
    return def;
  };
  it('la méthode simple 1.2.0 est valide', () => {
    expect(validateMethodDefinition(simpleMethod).issues).toEqual([]);
  });
  it('détecte champ inconnu, cycle, champ calculé obligatoire, option inconnue, contrôle incohérent', () => {
    const def = withType({
      fields: [
        { key: 'prob', label: 'Probabilité', type: 'enum', options: [{ key: 'faible', label: 'Faible' }] },
        { key: 'x', label: 'X', type: 'number', required: true, formula: { field: 'y' } },
        { key: 'y', label: 'Y', type: 'number', formula: { field: 'x' } },
        { key: 'z', label: 'Z', type: 'number', formula: { op: 'lookup', field: 'prob', table: { forte: 3 } } },
        { key: 'w', label: 'W', type: 'number', formula: { field: 'inconnu' } },
        { key: 'm', label: 'M', type: 'multienum', options: [{ key: 'o', label: 'O' }], formula: { value: 'o' } },
      ],
      rules: [{ key: 'r', severity: 'error', message: 'm', condition: { op: 'filled', field: 'absent' } }],
    });
    const messages = validateMethodDefinition(def).issues.map((i) => i.message);
    expect(messages).toEqual(
      expect.arrayContaining([
        'Un champ calculé ne peut pas être obligatoire (« X »).',
        'Les champs calculés dépendent les uns des autres en boucle : x → y → x.',
        'La correspondance de « Z » cite une option inconnue de « Probabilité » : forte.',
        'La formule de « W » utilise un champ inconnu : inconnu.',
        'Un champ de type « multienum » ne peut pas être calculé (« M »).',
        'Le contrôle « r » utilise un champ inconnu : absent.',
      ]),
    );
  });
});
