/**
 * Audit du 2026-12-11, FUN-01 et FUN-04 : cohérence entre les modèles de livrables et les méthodes fournies.
 * - FUN-01 : la Méthode simple et la Méthode par phases ont un registre des risques (type, cycle de vie, échelles d'exemple).
 * - FUN-04 : la note de cadrage d'un projet « Méthode par phases » relie chacune de ses sections à une donnée du projet,
 *   sans repli « à rédiger » ni emplacement à relier ; le tableau des risques se relie au registre.
 * Méthodes fournies réelles ; valeurs attendues écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { LIBRARY, previewLibrary } from '../../src/core/documents/library';
import { proposeDeliverableBindings } from '../../src/core/documents/library-deliverables';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';

const docTypeOf = (def: MethodDefinition) => def.objectTypes.find((t) => t.traits.includes('document'))!;
const slotsOf = (key: string) => [...previewLibrary(LIBRARY.find((t) => t.key === key)!).slots];
const propose = (key: string, def: MethodDefinition) => proposeDeliverableBindings(key, slotsOf(key), [], def, docTypeOf(def));
const sourceOf = (bs: Binding[], slot: string) => {
  const b = bs.find((x) => x.slot === slot);
  return !b ? undefined : b.kind === 'scalar' ? b.source : `${b.typeKey}:${b.columns.map((c) => `${c.column}=${c.source}`).sort().join(',')}`;
};

const CADRAGE = ['contexte', 'besoin', 'objectifs', 'perimetre', 'exclusions', 'parties_prenantes', 'contraintes', 'hypotheses', 'jalons', 'moyens', 'organisation', 'decisions_attendues', 'criteres_reussite'];

describe('Audit FUN-01 — registre des risques dans les méthodes fournies', () => {
  for (const def of [simpleMethod, phasesMethod] as MethodDefinition[]) {
    it(`${def.key}@${def.version} : type « risque », cycle de vie et échelles d'exemple`, () => {
      expect(validateMethodDefinition(def).issues).toEqual([]);
      const risque = def.objectTypes.find((t) => t.key === 'risque');
      expect(risque).toBeDefined();
      expect(def.workflows.some((w) => w.key === risque!.workflow)).toBe(true);
      const risks = def.modules?.risks as { types: { typeKey: string; probabilityField: string; impactField: string }[]; levels: unknown[] } | undefined;
      expect(risks?.types.map((t) => t.typeKey)).toEqual(['risque']);
      const champ = (k: string) => risque!.fields.find((f) => f.key === k) as { options?: unknown[] } | undefined;
      expect(champ(risks!.types[0]!.probabilityField)?.options?.length).toBeGreaterThanOrEqual(3);
      expect(champ(risks!.types[0]!.impactField)?.options?.length).toBeGreaterThanOrEqual(3);
      expect(risks!.levels.length).toBeGreaterThanOrEqual(3);
      // Aucun nom de personne en exemple (il finirait dans les exports anonymisés).
      expect(JSON.stringify(risque)).not.toMatch(/Durand/);
    });
  }
});

describe('Audit FUN-04 — note de cadrage remplie par la Méthode par phases', () => {
  it('chaque section se relie à un champ du projet, rien à rédiger ni à relier', () => {
    const r = propose('generique.note_cadrage', phasesMethod as MethodDefinition);
    expect(r.remaining).toEqual([]);
    expect(r.redacted).toEqual([]);
    for (const slot of [...CADRAGE, 'chef_projet', 'enveloppe_budgetaire']) expect(sourceOf(r.bindings, slot), slot).toBe(`project.fields.${slot}`);
    expect(sourceOf(r.bindings, 'nom')).toBe('project.name');
    expect(sourceOf(r.bindings, 'risques')).toBe('risque:ref=ref,statut=state,titre=title');
  });

  it('Méthode simple : les risques se relient au registre (sections de cadrage à rédiger, méthode volontairement légère)', () => {
    const r = propose('generique.note_cadrage', simpleMethod as MethodDefinition);
    expect(r.remaining).toEqual([]);
    expect(sourceOf(r.bindings, 'risques')).toBe('risque:ref=ref,statut=state,titre=title');
  });
});
