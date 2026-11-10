/**
 * SM-16 — « Méthode Atelier » en deux versions (jeu d'essai du critère (1) : 1.0.0 → 1.1.0). Format 2, identifiants
 * volontairement distinctifs (`ID_ATELIER`) pour que les essais prouvent qu'aucun ne se retrouve à l'écran (critère (4)).
 * Exemple générique : aucune règle propre à une organisation.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';

/** Tous les identifiants et clés posés par ce jeu : aucun ne doit apparaître dans un texte rendu à une personne. */
export const ID_ATELIER = [
  'user.atelier',
  'etp_cadrage_k1',
  'etp_realisation_k2',
  'etp_bilan_k3',
  'doc_note_x1',
  'doc_plan_x2',
  'doc_pv_x3',
  'doc_charte_x4',
  'doc_cr_x5',
  'reu_lancement_y1',
  'reu_copil_y2',
  'rgl_budget_z1',
  'rgl_risque_z2',
  'rgl_pv_z3',
  'rgl_stable_z4',
  'pt_cadrage_p1',
  'pt_recette_p2',
  'champ_budget_c1',
  'sorte_tache_s1',
] as const;

const ETAPES = [
  { key: 'etp_cadrage_k1', label: 'Cadrage' },
  { key: 'etp_realisation_k2', label: 'Réalisation' },
  { key: 'etp_bilan_k3', label: 'Bilan' },
];

function base(version: string): MethodDefinition {
  return {
    format: 'project-os/method',
    formatVersion: 2,
    key: 'user.atelier',
    version,
    name: 'Méthode Atelier',
    description: 'Méthode d’exemple.',
    projectFields: [{ key: 'champ_budget_c1', label: 'Budget', type: 'number' }],
    objectTypes: [{ key: 'sorte_tache_s1', label: 'Tâche', pluralLabel: 'Tâches', refPrefix: 'T', traits: ['action'], fields: [{ key: 'desc', label: 'Description', type: 'text' }] }],
    workflows: [],
    phases: [
      { ...ETAPES[0]!, points: [{ id: 'pt_cadrage_p1', label: 'Validation du cadrage', level: 'required', checks: [] }] },
      { ...ETAPES[1]!, points: [{ id: 'pt_recette_p2', label: 'Recette prononcée', level: 'required', checks: [] }] },
      { ...ETAPES[2]! },
    ],
    views: [],
    deliverables: [
      { id: 'doc_note_x1', label: 'Note de cadrage', phase: 'etp_cadrage_k1', typeKey: 'sorte_tache_s1', obligation: 'required' },
      { id: 'doc_plan_x2', label: 'Plan de projet', phase: 'etp_cadrage_k1', typeKey: 'sorte_tache_s1', obligation: 'optional' },
      { id: 'doc_pv_x3', label: 'Procès-verbal de recette', phase: 'etp_realisation_k2', typeKey: 'sorte_tache_s1', obligation: 'required' },
    ],
    expectedMeetings: [
      { id: 'reu_lancement_y1', label: 'Réunion de lancement', phase: 'etp_cadrage_k1', obligation: 'required' },
      { id: 'reu_copil_y2', label: 'Comité de pilotage', phase: 'etp_realisation_k2', obligation: 'optional' },
    ],
    conditionalRules: [
      { id: 'rgl_budget_z1', label: 'Budget élevé', when: { op: 'gte', field: 'champ_budget_c1', value: 10000 }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_plan_x2' } }] },
      { id: 'rgl_risque_z2', label: 'Risque fort', when: { op: 'filled', field: 'champ_budget_c1' }, then: [{ do: 'include', target: { kind: 'meeting', id: 'reu_copil_y2' } }] },
      { id: 'rgl_pv_z3', label: 'Recette formelle', when: { op: 'filled', field: 'champ_budget_c1' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_pv_x3' } }] },
      { id: 'rgl_stable_z4', label: 'Règle stable', when: { op: 'filled', field: 'champ_budget_c1' }, then: [{ do: 'exclude', target: { kind: 'meeting', id: 'reu_copil_y2' } }] },
    ],
  } as MethodDefinition;
}

export function atelier(version: '1.0.0' | '1.1.0'): MethodDefinition {
  const def = base(version);
  if (version === '1.0.0') return def;
  // 1.1.0 : + 2 documents, − 1 réunion, ~ 3 règles de la méthode, ~ 1 validation.
  def.deliverables!.push(
    { id: 'doc_charte_x4', label: 'Charte de projet', phase: 'etp_cadrage_k1', typeKey: 'sorte_tache_s1', obligation: 'required' },
    { id: 'doc_cr_x5', label: 'Compte rendu de comité', phase: 'etp_realisation_k2', typeKey: 'sorte_tache_s1', obligation: 'optional' },
  );
  def.expectedMeetings = def.expectedMeetings!.filter((m) => m.id !== 'reu_copil_y2');
  const [r1, r2, r3] = def.conditionalRules!;
  r1!.when = { op: 'gte', field: 'champ_budget_c1', value: 20000 };
  r2!.then = [{ do: 'include', target: { kind: 'meeting', id: 'reu_lancement_y1' } }];
  r3!.then = [{ do: 'make_optional', target: { kind: 'deliverable', id: 'doc_pv_x3' } }];
  def.phases[0]!.points![0] = { id: 'pt_cadrage_p1', label: 'Validation du cadrage', level: 'info', checks: [] };
  return def;
}
