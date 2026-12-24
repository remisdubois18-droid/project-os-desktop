/**
 * Descripteur **Asana** (D-585, UC-39) : tâches d'un projet, en lecture seule. D'après `developers.asana.com/reference/
 * gettasksforproject`, lu le 2026-12-24. Aucun compte réel essayé.
 *
 * - `GET /api/1.0/projects/{projet}/tasks`, `limit` de 1 à 100, page suivante dans `next_page.offset` (`null` à la fin).
 * - `opt_fields` : seuls les champs des colonnes sont demandés ; la description n'est pas lue.
 * - Une tâche a une section par projet : la colonne « Section » les liste toutes. Les sous-tâches ne sont pas annoncées par la
 *   documentation : elles ne sont pas demandées.
 */
import type { RestSourceDescriptor } from '../descriptor';

export const ASANA_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'asana-project-tasks',
  version: 1,
  label: 'Asana : tâches d’un projet',
  family: 'Gestion de projet',
  baseUrl: { suggested: 'https://app.asana.com', hint: 'Adresse d’Asana : https://app.asana.com.' },
  auth: ['bearer'],
  tokenHint: 'Jeton : un jeton d’accès personnel, créé dans la console des développeurs d’Asana. Votre organisation peut l’avoir interdit. Rien n’est écrit dans Asana.',
  resource: {
    path: 'api/1.0/projects/{projet}/tasks',
    params: [{ key: 'projet', label: 'Numéro du projet Asana (dans l’adresse de la page du projet)', pattern: '[1-9][0-9]{0,24}' }],
    query: { limit: '100', opt_fields: 'name,completed,assignee.name,start_on,due_on,memberships.section.name,tags.name,modified_at,permalink_url' },
  },
  pagination: { kind: 'body-cursor', pageSize: 100, cursorPointer: '/next_page/offset', cursorParam: 'offset' },
  records: {
    at: '/data',
    id: '/gid',
    columns: [
      { label: 'Titre', pointer: '/name', as: 'text' },
      { label: 'Statut', pointer: '/completed', as: 'text', labels: { false: 'À faire', true: 'Terminée' } },
      { label: 'Section', pointer: '/memberships', as: 'list', listItem: '/section/name' },
      { label: 'Responsable', pointer: '/assignee/name', as: 'text' },
      { label: 'Début', pointer: '/start_on', as: 'date' },
      { label: 'Échéance', pointer: '/due_on', as: 'date' },
      { label: 'Étiquettes', pointer: '/tags', as: 'list', listItem: '/name' },
      { label: 'Mis à jour', pointer: '/modified_at', as: 'datetime' },
      { label: 'Adresse', pointer: '/permalink_url', as: 'url' },
    ],
  },
  docsUrl: 'https://developers.asana.com/reference/gettasksforproject',
  checkedAgainst: 'documentation d’Asana, lue le 2026-12-24 ; aucun compte réel essayé',
};
