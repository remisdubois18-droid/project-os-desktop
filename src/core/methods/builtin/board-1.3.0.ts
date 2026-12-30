/**
 * Méthode fournie « Tableau libre », version 1.3.0. Version figée précédente : 1.2.0 (`board-1.2.0.ts`, restée intacte), recopiée à `version`
 * près et à ceci : une échéance placée avant le début est refusée, comme dans les autres méthodes (audit du 2026-12-30, D-1231). Rien d'autre
 * ne change ; l'échéance reste rangée en date, pas en échéance de tâche (D-66). Version figée une fois livrée : toute modification publiée
 * change le numéro de version (les versions publiées sont immuables dans les espaces).
 */
import type { MethodDefinition } from '../../contracts/method';

export const boardMethod_1_3_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.board',
  version: '1.3.0',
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
      rules: [
        {
          key: 'echeance_apres_debut',
          severity: 'error',
          message: 'L’échéance ne peut pas précéder la date de début.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'debut' } },
              { op: 'not', condition: { op: 'filled', field: 'echeance' } },
              { op: 'gte', field: 'echeance', otherField: 'debut' },
            ],
          },
        },
      ],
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
