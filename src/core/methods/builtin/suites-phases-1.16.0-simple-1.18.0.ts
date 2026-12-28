/**
 * Suites du projet (D-793, D-794), communes aux méthodes fournies « par phases » 1.16.0 et « simple » 1.18.0. Même type et mêmes statuts que
 * l'exemple du Studio (`core/followups/recommended.ts`), écrits ici en toutes lettres : une version remise ne change plus.
 */
import type { ObjectTypeDef, WorkflowDef } from '../../contracts/method';

export const SUITE_TYPE: ObjectTypeDef = {
  key: 'suite',
  label: 'Suite',
  pluralLabel: 'Suites',
  refPrefix: 'SU',
  titleLabel: 'À suivre',
  description: 'Ce qui reste à surveiller une fois le projet clôturé : une garantie, un contrat, une réserve, un résultat à mesurer.',
  traits: [],
  roles: { due: 'echeance', assignee: 'suivi_par', description: 'detail' },
  workflow: 'cycle_suite',
  fields: [
    { key: 'nature', label: 'Nature', type: 'enum', options: [{ key: 'garantie', label: 'Garantie' }, { key: 'contrat', label: 'Contrat' }, { key: 'reserve', label: 'Réserve' }, { key: 'somme', label: 'Somme à rendre' }, { key: 'preuve', label: 'Preuve à renouveler' }, { key: 'resultat', label: 'Résultat à mesurer' }, { key: 'autre', label: 'Autre' }] },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'suivi_par', label: 'Responsable', type: 'person' },
    { key: 'detail', label: 'Détail', type: 'longtext' },
    { key: 'attendu', label: 'Résultat attendu', type: 'text', description: 'Exemple : « Délai de traitement réduit de moitié ».', visibleWhen: { op: 'eq', field: 'nature', value: 'resultat' } },
    { key: 'constate', label: 'Ce qui a été constaté', type: 'longtext' },
  ],
};

export const SUITE_STATUTS: WorkflowDef = {
  key: 'cycle_suite',
  label: 'Suivi des suites',
  initial: 'a_suivre',
  states: [
    { key: 'a_suivre', label: 'À suivre', category: 'todo' },
    { key: 'terminee', label: 'Terminée', category: 'done' },
    { key: 'sans_suite', label: 'Sans suite', category: 'cancelled' },
  ],
};

/** Bloc `modules.followups`. */
export const SUITES_REGLAGE = {
  typeKey: 'suite',
  kindField: 'nature',
  expectedField: 'attendu',
  outcomeField: 'constate',
  dates: [{ typeKey: 'mise_en_production', dateField: 'fin_garantie' }],
  noticeDays: 30,
};
