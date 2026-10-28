/**
 * Méthode fournie « vierge », version 1.1.0. Ne jamais modifier ce fichier une fois diffusé : des espaces existants
 * contiendront cette version (empreinte vérifiée par tests/unit/builtin-frozen.test.ts).
 * Version figée précédente : 1.0.0 (`blank-1.0.0.ts`). Aucun numéro retiré pour cette méthode.
 * 1.1.0 = 1.0.0 + le type « Document » (fichiers rangés) avec un suivi à deux états, sans cycle imposé. Rien d'autre ne change.
 */
import type { MethodDefinition } from '../../contracts/method';

export const blankMethod_1_1_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.blank',
  version: '1.1.0',
  name: 'Méthode vierge',
  description:
    'Point de départ minimal : une liste d’actions avec deux statuts, et des documents ; sans phase ni livrable. À enrichir dans « Méthodes ».',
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
    {
      key: 'document',
      label: 'Document',
      pluralLabel: 'Documents',
      refPrefix: 'DOC',
      description: 'Un fichier rangé dans le projet, ou un document rempli depuis un modèle ; chaque nouvelle version est gardée.',
      traits: ['document'],
      workflow: 'document',
      fields: [
        { key: 'redacteur', label: 'Rédacteur', type: 'person' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'description', label: 'Description', type: 'longtext' },
      ],
      roles: { assignee: 'redacteur', due: 'echeance', description: 'description' },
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
    {
      key: 'document',
      label: 'Suivi des documents',
      initial: 'en_cours',
      states: [
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'termine', label: 'Terminé', category: 'done' },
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
