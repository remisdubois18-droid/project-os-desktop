/**
 * BAO-26, étape 2 — aide du Studio « Type Jalon » : type valide de trait `milestone`, date de rôle `date`, responsable
 * facultatif, deux états avec leurs catégories, clés libres, vues choisies seulement (l'effet sur le tableau de bord est vérifié
 * par l'e2e `bao26-jalons`).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod } from '../../src/core/methods/builtin';
import { addMilestoneType, milestoneViewChoices } from '../../src/core/studio-extras/milestone-type';

const base = (): MethodDefinition => structuredClone(simpleMethod) as MethodDefinition;

describe('BAO-26 étape 2 — type Jalon', () => {
  it('ajoute un type valide de trait milestone, date de rôle date, responsable facultatif, deux états', () => {
    const r = addMilestoneType(base());
    expect(r.issues).toEqual([]);
    expect(validateMethodDefinition(r.definition).ok).toBe(true);
    const t = r.definition!.objectTypes.at(-1)!;
    expect(t).toMatchObject({ key: 'jalon', label: 'Jalon', pluralLabel: 'Jalons', traits: ['milestone'], workflow: 'jalon', roles: { date: 'date', assignee: 'responsable' } });
    expect(t.fields).toEqual([
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'responsable', label: 'Responsable', type: 'person' },
    ]);
    expect(t.fields.some((f) => f.required)).toBe(false);
    expect(t.roles).not.toHaveProperty('start');
    expect(t.roles).not.toHaveProperty('due');
    const wf = r.definition!.workflows.find((w) => w.key === t.workflow)!;
    expect(wf.initial).toBe('prevu');
    expect(wf.states.map((s) => [s.key, s.label, s.category])).toEqual([
      ['prevu', 'Prévu', 'todo'],
      ['atteint', 'Atteint', 'done'],
    ]);
    // Méthode simple 1.8.0 (audit US-037) : seul le type « Mise en production » porte déjà le trait ; le jalon ajouté est le second.
    expect(base().objectTypes.filter((x) => x.traits.includes('milestone')).map((x) => x.key)).toEqual(['mise_en_production']);
  });

  it('clés libres : un second ajout prend jalon_2, un autre préfixe et un autre workflow', () => {
    const once = addMilestoneType(base()).definition!;
    const twice = addMilestoneType(once);
    expect(twice.issues).toEqual([]);
    expect(twice.keys).toMatchObject({ type: 'jalon_2', workflow: 'jalon_2' });
    const prefixes = twice.definition!.objectTypes.map((t) => t.refPrefix);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    expect(once.objectTypes.at(-1)!.refPrefix).toBe('J');
    expect(twice.definition!.objectTypes.at(-1)!.refPrefix).toBe('JA');
  });

  it('vues : seules les vues choisies reçoivent le type ; frise et calendrier proposés', () => {
    const def = base();
    const choices = milestoneViewChoices(def);
    const suggested = choices.filter((c) => c.suggested).map((c) => c.key);
    expect(suggested).toEqual(def.views.filter((v) => v.kind === 'timeline' || v.kind === 'calendar').map((v) => v.key));
    expect(suggested.length).toBeGreaterThan(0);
    const r = addMilestoneType(def, [...suggested, 'inconnue']);
    expect(r.issues).toEqual([]);
    for (const v of r.definition!.views) expect(v.typeKeys.includes('jalon')).toBe(suggested.includes(v.key));
    expect(addMilestoneType(def).definition!.views).toEqual(def.views);
  });
});
