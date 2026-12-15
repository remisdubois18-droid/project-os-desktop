/**
 * FINITIONS-D280 F4, point 5 (BAO-12-D1) : aide commune `definitionAdditions` (`core/studio/module-blocks.ts`), appelée par
 * `recommendedAdditions` (Studio, avec les champs de projet) et `recommendedStakeholderAdditions` (parties prenantes, sans eux).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
// Méthode simple 1.8.0 : sans champ « Budget envisagé » sur la fiche (la 1.9.0 de D-352 l'a déjà).
import { simpleMethod_1_8_0 as simpleMethod } from '../../src/core/methods/builtin';
import { definitionAdditions, recommendedAdditions } from '../../src/core/studio/module-blocks';

function withAdditions(def: MethodDefinition): MethodDefinition {
  const after: MethodDefinition = structuredClone(def);
  const first = after.objectTypes[0]!;
  first.fields.push({ key: 'f4_champ', label: 'Champ F4', type: 'text' });
  after.projectFields.push({ key: 'f4_projet', label: 'Projet F4', type: 'text' });
  after.workflows.push({ ...structuredClone(after.workflows[0]!), key: 'f4_wf', label: 'Statuts F4' });
  after.objectTypes.push({ ...structuredClone(first), key: 'f4_type', label: 'Type F4', fields: [] });
  return after;
}

describe('definitionAdditions (aide commune, BAO-12-D1)', () => {
  const before = simpleMethod;
  const after = withAdditions(before);
  const typeLabel = before.objectTypes[0]!.label;

  it('avec les champs de projet : types, statuts, champs de projet, puis champs ajoutés à un type déjà là', () => {
    expect(definitionAdditions(before, after, { projectFields: true })).toEqual([
      'type d’élément « Type F4 »',
      'statuts « Statuts F4 »',
      'champ de projet « Projet F4 »',
      `champ « Champ F4 » du type « ${typeLabel} »`,
    ]);
  });

  it('sans les champs de projet (parties prenantes) : aucun champ de projet compté', () => {
    expect(definitionAdditions(before, after, { projectFields: false })).toEqual([
      'type d’élément « Type F4 »',
      'statuts « Statuts F4 »',
      `champ « Champ F4 » du type « ${typeLabel} »`,
    ]);
  });

  it('rien d’ajouté : liste vide ; ce qui est retiré n’est pas dit', () => {
    expect(definitionAdditions(before, structuredClone(before), { projectFields: true })).toEqual([]);
    expect(definitionAdditions(after, before, { projectFields: true })).toEqual([]);
  });
});

// Relecture du moment C de F4 (C1) : la ligne « champ de projet » vue par l'appelant du Studio (l'enveloppe des Finances).
describe('F4, appelant du Studio', () => {
  it('Studio : l’exemple Finances annonce le champ de projet de l’enveloppe', () => {
    expect(recommendedAdditions(simpleMethod, 'finance').some((l) => l.startsWith('champ de projet « '))).toBe(true);
  });
});
