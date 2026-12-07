/**
 * MANDAT D-288, tranche l3-2 (L3.5-e) — méthode d'EXEMPLE « Intervention réseau » : un exemple **neutre et fictif** d'une méthode
 * configurable pour un petit projet ou un projet critique. Ce n'est ni une méthode fournie, ni une règle du noyau : aucune organisation
 * n'est nommée, aucune règle réelle n'est reprise (consigne CLAUDE.md : une méthodologie d'organisation est un pack facultatif). Les
 * étapes, documents, rôles et règles ci-dessous attendent la relecture et la validation d'une personne habilitée (recette humaine) ;
 * on les adapte dans le Studio comme n'importe quelle méthode importée.
 *
 * Deux versions :
 * - 1.0.0 : le procès-verbal de réception est **facultatif** ;
 * - 1.1.0 : seule différence, le procès-verbal de réception devient **obligatoire** (recette finale du mandat, étape 1 : un seul des
 *   deux projets créés en 1.0.0 migre, l'autre reste en 1.0.0 et n'exige pas le procès-verbal).
 *
 * Le pack importable `intervention-reseau-1.0.0.json` (même dossier) est produit depuis ce fichier par `buildPack` (enveloppe 2) ;
 * `tests/unit/mandat-l3-2-exemple.test.ts` vérifie qu'il n'a pas dérivé. La base (sortes d'éléments, statuts, vues) est la « Méthode par
 * phases » **1.3.0 figée**, pour que l'exemple ne bouge pas quand la méthode fournie évolue.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { phasesMethod_1_3_0 } from '../../../src/core/methods/builtin';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export const INTERVENTION_RESEAU_KEY = 'exemple.intervention_reseau';
export const INTERVENTION_RESEAU_NOM = 'Intervention réseau';
/** Date fixe de l'enveloppe du pack d'exemple (le pack doit se régénérer à l'octet). */
export const INTERVENTION_RESEAU_EXPORTED_AT = '2026-12-07T00:00:00.000Z';

/** Version 1.0.0 : procès-verbal de réception facultatif. */
export function interventionReseau_1_0_0(): MethodDefinition {
  const base: Souple = structuredClone(phasesMethod_1_3_0);
  const def: Souple = {
    format: base.format,
    formatVersion: 2,
    key: INTERVENTION_RESEAU_KEY,
    version: '1.0.0',
    name: INTERVENTION_RESEAU_NOM,
    description:
      'Exemple neutre et fictif d’une méthode pour un petit projet ou un projet critique. Aucune règle d’organisation n’y est reprise : à adapter, puis à faire valider par une personne habilitée avant tout usage réel.',
    projectFields: [
      {
        key: 'criticite',
        label: 'Criticité',
        type: 'enum',
        required: true,
        options: [
          { key: 'petit', label: 'Petit projet' },
          { key: 'critique', label: 'Projet critique' },
        ],
      },
    ],
    projectCriticality: { field: 'criticite' },
    projectRoles: [
      { key: 'chef_projet', label: 'Chef de projet' },
      { key: 'responsable_technique', label: 'Responsable technique' },
      { key: 'commanditaire', label: 'Commanditaire' },
    ],
    objectTypes: base.objectTypes,
    workflows: base.workflows,
    views: base.views,
    phases: [
      {
        key: 'preparation',
        label: 'Préparation',
        ownerRole: 'chef_projet',
        exit: { id: 'sortie_preparation', label: 'Préparation validée', deciderRole: 'responsable_technique', checks: [] },
      },
      {
        key: 'intervention',
        label: 'Intervention',
        ownerRole: 'chef_projet',
        // « Revue des risques » n'existe que si la règle « Projet critique » l'ajoute.
        points: [{ id: 'pt_revue_risques', label: 'Revue des risques', level: 'required', appliesByDefault: false, deciderRole: 'commanditaire', checks: [] }],
        exit: { id: 'sortie_intervention', label: 'Réception de l’intervention', deciderRole: 'commanditaire', checks: [] },
      },
    ],
    // Clôture sans rôle décideur : l'essai doit le dire (« non précisé par la méthode »).
    closure: { id: 'cloture_projet', checks: [] },
    deliverables: [
      { id: 'doc_fiche', label: 'Fiche d’intervention', phase: 'preparation', point: 'sortie_preparation', typeKey: 'livrable', obligation: 'required' },
      { id: 'doc_retour', label: 'Plan de retour arrière', phase: 'preparation', point: 'sortie_preparation', typeKey: 'livrable', obligation: 'optional' },
      { id: 'doc_pv', label: 'Procès-verbal de réception', phase: 'intervention', point: 'sortie_intervention', typeKey: 'livrable', obligation: 'optional' },
    ],
    expectedMeetings: [{ id: 'reu_go', label: 'Réunion de décision d’intervention', phase: 'preparation', obligation: 'optional' }],
    conditionalRules: [
      {
        id: 'regle_critique',
        label: 'Projet critique',
        when: { op: 'eq', field: 'criticite', value: 'critique' },
        then: [
          { do: 'require', target: { kind: 'deliverable', id: 'doc_retour' } },
          { do: 'require', target: { kind: 'meeting', id: 'reu_go' } },
          { do: 'include', target: { kind: 'point', id: 'pt_revue_risques' } },
        ],
      },
    ],
  };
  return def as MethodDefinition;
}

/** Version 1.1.0 : seule différence, le procès-verbal de réception devient obligatoire. */
export function interventionReseau_1_1_0(): MethodDefinition {
  const def: Souple = interventionReseau_1_0_0();
  def.version = '1.1.0';
  def.deliverables.find((d: Souple) => d.id === 'doc_pv').obligation = 'required';
  return def as MethodDefinition;
}

/** Les deux scénarios de l'essai : réponses à la fiche du projet. */
export const SCENARIO_PETIT = { criticite: 'petit' } as const;
export const SCENARIO_CRITIQUE = { criticite: 'critique' } as const;
