/**
 * Méthode fournie « vierge », version 1.0.0 — FIGÉE. Ne jamais modifier ce fichier : des espaces existants contiennent
 * cette version (empreinte vérifiée par tests/unit/builtin-frozen.test.ts). Définition recopiée à l'identique de l'ancien
 * `blank.ts` (qui n'est plus que le pointeur vers la version courante).
 */
import type { MethodDefinition } from '../../contracts/method';

export const blankMethod_1_0_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.blank',
  version: '1.0.0',
  name: 'Méthode vierge',
  description:
    'Point de départ minimal : une liste d’actions avec deux statuts, sans phase ni livrable. À enrichir dans le Studio.',
  projectFields: [],
  objectTypes: [
    {
      key: 'action',
      label: 'Action',
      pluralLabel: 'Actions',
      refPrefix: 'A',
      traits: ['action'],
      workflow: 'action',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
      ],
      roles: { due: 'echeance', description: 'description' },
    },
  ],
  workflows: [
    {
      key: 'action',
      label: 'Suivi des actions',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'fait', label: 'Fait', category: 'done' },
      ],
    },
  ],
  phases: [],
  views: [
    { key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'echeance'] },
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['action'] },
  ],
};
