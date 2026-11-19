/**
 * BAO-26, étape 1 — aide du Studio « Estimation à trois points » : champs ajoutés, clés libres sans collision, formules et
 * contrôle exacts, bloc de charge inchangé (case décochée) ou changé (case cochée), refus clair d'un type absent. Les valeurs
 * sont calculées par le moteur réel (`applyFormulas`, `evaluateRules`) et comparées à des valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { applyFormulas } from '../../src/core/domain/expressions';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { evaluateRules } from '../../src/core/domain/rules';
import { simpleMethod } from '../../src/core/methods/builtin';
import { addThreePointEstimate, THREE_POINT_RULE_MESSAGE } from '../../src/core/studio-extras/three-point';

const base = (): MethodDefinition => structuredClone(simpleMethod) as MethodDefinition;

/** Brouillon avec un bloc de charge sur `action` (champ `charge` saisi) et un champ déjà nommé « optimiste ». */
function withLoad(): MethodDefinition {
  const def = base();
  def.objectTypes = def.objectTypes.map((t) =>
    t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'charge', label: 'Charge', type: 'number' }, { key: 'optimiste', label: 'Ancien', type: 'text' }] } : t,
  );
  def.modules = { ...(def.modules ?? {}), finance: { workload: { types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' } } };
  return def;
}

const typeOf = (def: MethodDefinition, key = 'action'): ObjectTypeDef => def.objectTypes.find((t) => t.key === key)!;
const rulesOk = (type: ObjectTypeDef, fields: Record<string, number>) => evaluateRules(type, { title: 't', state: null, fields: applyFormulas(type.fields, fields) });

describe('BAO-26 étape 1 — estimation à trois points', () => {
  it('ajoute trois champs nombre, deux champs calculés et un contrôle ; brouillon valide', () => {
    const r = addThreePointEstimate(base(), 'action');
    expect(r.issues).toEqual([]);
    expect(r.definition).not.toBeNull();
    expect(validateMethodDefinition(r.definition).ok).toBe(true);
    const t = typeOf(r.definition!);
    const k = r.keys!;
    expect([k.optimistic, k.likely, k.pessimistic, k.estimate, k.deviation]).toEqual(['optimiste', 'probable', 'pessimiste', 'charge_estimee', 'ecart_type']);
    const added = t.fields.slice(-5);
    expect(added.map((f) => [f.label, f.type, Boolean(f.formula)])).toEqual([
      ['Optimiste', 'number', false],
      ['Probable', 'number', false],
      ['Pessimiste', 'number', false],
      ['Charge estimée', 'number', true],
      ['Écart type', 'number', true],
    ]);
    expect(t.rules!.at(-1)).toMatchObject({ key: k.rule, severity: 'error', message: THREE_POINT_RULE_MESSAGE });
    // Les autres types ne changent pas ; l'entrée n'est pas modifiée.
    expect(r.definition!.objectTypes.filter((x) => x.key !== 'action')).toEqual(base().objectTypes.filter((x) => x.key !== 'action'));
    expect(typeOf(base()).fields.some((f) => f.key === 'optimiste')).toBe(false);
  });

  it('formule exacte, calculée par le moteur réel : O = 2, P = 4, Pe = 12 → 5 ; écart type 1,7', () => {
    const r = addThreePointEstimate(base(), 'action');
    const t = typeOf(r.definition!);
    const out = applyFormulas(t.fields, { optimiste: 2, probable: 4, pessimiste: 12 });
    expect(out.charge_estimee).toBe(5); // (2 + 16 + 12) / 6 = 5
    expect(out.ecart_type).toBe(1.7); // (12 − 2) / 6 = 1,666… → 1,7
    // Arrondi à l'unité de la charge : (1 + 4×2 + 4) / 6 = 13/6 = 2,17 → 2 ; écart (4 − 1)/6 = 0,5.
    const out2 = applyFormulas(t.fields, { optimiste: 1, probable: 2, pessimiste: 4 });
    expect(out2.charge_estimee).toBe(2);
    expect(out2.ecart_type).toBe(0.5);
    // Une valeur manquante : aucun résultat.
    expect(applyFormulas(t.fields, { optimiste: 2, probable: 4 }).charge_estimee).toBeUndefined();
  });

  it('contrôle : ne s’applique que si les trois champs sont remplis ; ordre faux refusé avec la phrase', () => {
    const t = typeOf(addThreePointEstimate(base(), 'action').definition!);
    expect(rulesOk(t, {}).errors).toEqual([]);
    expect(rulesOk(t, { optimiste: 9 }).errors).toEqual([]);
    expect(rulesOk(t, { optimiste: 9, pessimiste: 1 }).errors).toEqual([]);
    expect(rulesOk(t, { optimiste: 2, probable: 4, pessimiste: 12 }).errors).toEqual([]);
    expect(rulesOk(t, { optimiste: 4, probable: 4, pessimiste: 4 }).errors).toEqual([]);
    expect(rulesOk(t, { optimiste: 5, probable: 4, pessimiste: 12 }).errors.map((e) => e.message)).toEqual([THREE_POINT_RULE_MESSAGE]);
    expect(rulesOk(t, { optimiste: 2, probable: 13, pessimiste: 12 }).errors.map((e) => e.message)).toEqual([THREE_POINT_RULE_MESSAGE]);
    expect(rulesOk(t, { optimiste: 0, probable: 0, pessimiste: 0 }).errors).toEqual([]);
  });

  it('clés libres choisies sans collision (champ « optimiste » existant, contrôle déjà présent)', () => {
    const def = withLoad();
    const once = addThreePointEstimate(def, 'action').definition!;
    expect(typeOf(once).fields.slice(-5).map((f) => f.key)).toEqual(['optimiste_2', 'probable', 'pessimiste', 'charge_estimee', 'ecart_type']);
    const twice = addThreePointEstimate(once, 'action');
    expect(twice.issues).toEqual([]);
    expect(twice.keys).toMatchObject({ optimistic: 'optimiste_3', likely: 'probable_2', pessimistic: 'pessimiste_2', estimate: 'charge_estimee_2', deviation: 'ecart_type_2', rule: 'estimation_trois_points_2' });
    const keys = typeOf(twice.definition!).fields.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    // La formule du second ajout lit ses propres champs.
    expect(applyFormulas(typeOf(twice.definition!).fields, { optimiste_3: 2, probable_2: 4, pessimiste_2: 12 }).charge_estimee_2).toBe(5);
  });

  it('bloc de charge : inchangé si la case est décochée, pris si elle est cochée ; unité dans la description', () => {
    const def = withLoad();
    const off = addThreePointEstimate(def, 'action', false).definition!;
    expect(off.modules).toEqual(def.modules);
    const on = addThreePointEstimate(def, 'action', true);
    expect(on.issues).toEqual([]);
    expect((on.definition!.modules as { finance: { workload: { types: { loadField: string }[]; unit: string; period: string } } }).finance.workload).toEqual({
      types: [{ typeKey: 'action', loadField: 'charge_estimee' }],
      period: 'week',
      unit: 'j',
    });
    expect(typeOf(on.definition!).fields.find((f) => f.key === 'charge_estimee')!.description).toContain('en j');
    // Sans bloc de charge, la case ne change rien.
    expect(addThreePointEstimate(base(), 'action', true).definition!.modules).toEqual(base().modules);
  });

  it('formulaire en sections : une section « Estimation à trois points » est ajoutée', () => {
    const def = base();
    def.objectTypes = def.objectTypes.map((t) => (t.key === 'action' ? { ...t, form: { sections: [{ key: 'estimation', label: 'Autre', fields: ['description'] }] } } : t));
    const r = addThreePointEstimate(def, 'action');
    expect(r.issues).toEqual([]);
    expect(typeOf(r.definition!).form!.sections.at(-1)).toEqual({
      key: 'estimation_2',
      label: 'Estimation à trois points',
      fields: ['optimiste', 'probable', 'pessimiste', 'charge_estimee', 'ecart_type'],
    });
  });

  it('refus clair si le type n’existe pas', () => {
    const r = addThreePointEstimate(base(), 'inconnu');
    expect(r.definition).toBeNull();
    expect(r.issues).toEqual(['Le type « inconnu » n’existe pas dans le brouillon : choisissez un type existant.']);
  });
});
