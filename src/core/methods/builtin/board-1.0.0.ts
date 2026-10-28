/**
 * Méthode fournie « Tableau libre » (D1B, UC-16) : des cartes rangées dans des colonnes que la personne crée ; **aucune
 * étape n'est imposée**. Le type « Carte » n'a ni flux ni échéance : placer une carte dans une colonne ne change aucune étape
 * de la méthode et ne la marque ni terminée ni en retard (tableau de bord et rappels). Version figée : toute modification
 * publiée change le numéro de version (les versions publiées sont immuables dans les espaces).
 *
 * C'est la méthode qui rend visible le mode libre du tableau Kanban (`boardMode` : aucun type de la vue n'a de flux) ;
 * les colonnes sont celles du projet (`board_columns`), jamais celles de la méthode.
 */
import type { MethodDefinition } from '../../contracts/method';

export const boardMethod_1_0_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.board',
  version: '1.0.0',
  name: 'Tableau libre',
  description: 'Des cartes rangées dans des colonnes que vous créez ; aucune étape imposée.',
  projectFields: [],
  objectTypes: [
    {
      key: 'carte',
      label: 'Carte',
      pluralLabel: 'Cartes',
      refPrefix: 'C',
      traits: ['action'],
      fields: [{ key: 'description', label: 'Description', type: 'longtext' }],
      roles: { description: 'description' },
    },
  ],
  workflows: [],
  phases: [],
  views: [
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['carte'] },
    { key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['carte'], columns: ['ref', 'title'] },
  ],
  // Rien n'est « terminé » dans un tableau sans étapes : aucun encart d'avancement ni de retards.
  dashboard: {
    cards: [
      { kind: 'view', view: 'kanban', label: 'Cartes', limit: 10 },
      { kind: 'builtin', key: 'activite' },
    ],
  },
};
