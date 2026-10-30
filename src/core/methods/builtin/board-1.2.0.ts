/**
 * Méthode fournie « Tableau libre », version 1.2.0 (TL1, UC-04, UC-14). Version figée précédente : 1.0.0 ; 1.1.0 jamais
 * diffusée ; 1.2.0 = 1.0.0 + responsable, début, échéance, vues Calendrier et Planning ; rien d'autre ne change. L'échéance
 * est rangée en date, pas en échéance de tâche, pour ne rien changer au tableau de bord ni aux rappels (D-66) : aucun
 * calcul du projet ne lit le rôle de date d'un type sans flux. Version figée : toute modification publiée change le
 * numéro de version (les versions publiées sont immuables dans les espaces).
 */
import type { MethodDefinition } from '../../contracts/method';

export const boardMethod_1_2_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.board',
  version: '1.2.0',
  name: 'Tableau libre',
  description:
    'Des cartes rangées dans des colonnes que vous créez ; aucune étape imposée. Chaque carte peut avoir un responsable, un début et une échéance.',
  projectFields: [],
  objectTypes: [
    {
      key: 'carte',
      label: 'Carte',
      pluralLabel: 'Cartes',
      refPrefix: 'C',
      traits: ['action'],
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
      ],
      // Pas de rôle « due » : voir D-66 et la fiche TL1 (constat 6).
      roles: { description: 'description', assignee: 'responsable', start: 'debut', date: 'echeance' },
    },
  ],
  workflows: [],
  phases: [],
  views: [
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['carte'] },
    { key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['carte'], columns: ['ref', 'title', 'responsable', 'debut', 'echeance'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['carte'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['carte'] },
  ],
  dashboard: {
    cards: [
      { kind: 'view', view: 'kanban', label: 'Cartes', limit: 10 },
      { kind: 'builtin', key: 'activite' },
    ],
  },
};
