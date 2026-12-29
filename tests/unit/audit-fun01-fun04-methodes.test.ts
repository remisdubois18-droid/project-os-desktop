/**
 * Audit du 2026-12-11, FUN-01 et FUN-04 : cohérence entre les modèles de livrables et les méthodes fournies.
 * - FUN-01 : la Méthode simple et la Méthode par phases ont un registre des risques (type, cycle de vie, échelles d'exemple).
 * - FUN-04 et US-027 (D-352) : la note de cadrage d'un projet « Méthode par phases » ou « Méthode simple » relie chacune de ses
 *   sections à une donnée du projet, sans repli « à rédiger » ni emplacement à relier ; le tableau des risques se relie au registre.
 * - US-026 (D-352) : parties prenantes dans les deux méthodes ; marchés et recette complète dans la Méthode par phases.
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

describe('Audit FUN-04 et US-027 (D-352) — note de cadrage remplie par les deux méthodes fournies', () => {
  for (const def of [phasesMethod, simpleMethod] as MethodDefinition[]) {
    it(`${def.key}@${def.version} : chaque section se relie à un champ du projet, rien à rédiger ni à relier`, () => {
      const r = propose('generique.note_cadrage', def);
      expect(r.remaining).toEqual([]);
      expect(r.redacted).toEqual([]);
      for (const slot of [...CADRAGE, 'chef_projet', 'enveloppe_budgetaire']) expect(sourceOf(r.bindings, slot), slot).toBe(`project.fields.${slot}`);
      expect(sourceOf(r.bindings, 'nom')).toBe('project.name');
      expect(sourceOf(r.bindings, 'risques')).toBe('risque:ref=ref,statut=state,titre=title');
    });
  }

  it('les deux méthodes portent les mêmes champs de cadrage, dans une section « Cadrage » repliée de la fiche', () => {
    const cadrage = (def: MethodDefinition) => def.projectForm?.sections.find((x) => x.key === 'cadrage');
    // NOV-01 : seule l'aide de la section diffère (la Méthode simple 1.14.0 nomme le bouton « Créer un livrable (note de cadrage…) »).
    const { description: _a, ...simple } = cadrage(simpleMethod as MethodDefinition)!;
    const { description: _b, ...phases } = cadrage(phasesMethod as MethodDefinition)!;
    expect(simple).toEqual(phases);
    expect(cadrage(simpleMethod as MethodDefinition)?.collapsed).toBe(true);
  });
});

describe('Audit US-026 (D-352) — parties prenantes, marchés et recette dans les méthodes fournies', () => {
  it('les deux méthodes : registre des parties prenantes, plan de communication, RACI', () => {
    for (const def of [simpleMethod, phasesMethod] as MethodDefinition[]) {
      const st = def.modules?.stakeholders as { types: { typeKey: string }[]; plan?: { typeKey: string }; raci?: { activityTypes: string[] } };
      expect(st.types.map((t) => t.typeKey), def.key).toEqual(['partie_prenante']);
      expect(st.plan?.typeKey).toBe('communication_prevue');
      expect(st.raci?.activityTypes).toContain('action');
    }
  });

  it('Méthode par phases : marchés et recette complète (six rôles, avec les exigences depuis D-870)', () => {
    const def = phasesMethod as MethodDefinition;
    const pr = def.modules?.procurement as { contracts: { typeKey: string }[]; pieces: { typeKey: string }[] };
    expect(pr.contracts.map((c) => c.typeKey)).toEqual(['marche']);
    expect(pr.pieces.map((c) => c.typeKey)).toEqual(['devis', 'commande', 'facture']);
    expect(Object.keys(def.modules?.quality as object).sort()).toEqual(['anomalies', 'campaigns', 'executions', 'requirements', 'reserves', 'tests']);
  });

  it('aucun champ de personne « responsable » hors des actions et des livrables (clé que « Pour vous » reconnaît)', () => {
    for (const def of [simpleMethod, phasesMethod] as MethodDefinition[]) {
      const porteurs = def.objectTypes.filter((t) => t.fields.some((f) => f.key === 'responsable')).map((t) => t.key);
      expect(porteurs.filter((k) => k !== 'action' && k !== 'livrable'), def.key).toEqual([]);
    }
  });
});
