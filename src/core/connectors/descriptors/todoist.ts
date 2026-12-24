/**
 * Descripteur **Todoist** (D-585, UC-39) : tâches **en cours** d'un projet, en lecture seule. D'après le client officiel
 * `Doist/todoist-sdk-typescript` (adresses, arguments et forme d'une tâche), lu le 2026-12-24. Aucun compte réel essayé.
 *
 * - `GET /api/v1/tasks?project_id=…` : réponse `{ results, next_cursor }`, page suivante par `cursor`.
 * - Todoist ne rend ici que les tâches en cours : une tâche terminée n'est plus dans la liste, et l'analyse la signale comme
 *   absente de l'outil. Project OS ne change pas son statut.
 * - Priorité : 1 (normale) à 4 (la plus haute), fixée par l'API ; l'application Todoist affiche l'ordre inverse (P1 à P4).
 * - Le responsable n'est rendu que par un numéro : il n'est pas lu.
 */
import type { RestSourceDescriptor } from '../descriptor';

export const TODOIST_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'todoist-project-tasks',
  version: 1,
  label: 'Todoist : tâches en cours d’un projet',
  family: 'Gestion de projet',
  baseUrl: { suggested: 'https://api.todoist.com', hint: 'Adresse de Todoist : https://api.todoist.com.' },
  auth: ['bearer'],
  tokenHint: 'Jeton : votre jeton d’API Todoist (Paramètres, Intégrations, Développeur). Seules les tâches en cours sont lues. Rien n’est écrit dans Todoist.',
  resource: {
    path: 'api/v1/tasks',
    params: [{ key: 'projet', label: 'Identifiant du projet Todoist (fin de l’adresse de la page du projet)', pattern: '[A-Za-z0-9]{4,40}' }],
    query: { project_id: '{projet}', limit: '200' },
  },
  pagination: { kind: 'body-cursor', pageSize: 200, cursorPointer: '/next_cursor', cursorParam: 'cursor' },
  records: {
    at: '/results',
    id: '/id',
    skipIf: ['/is_deleted'],
    columns: [
      { label: 'Titre', pointer: '/content', as: 'text' },
      { label: 'Priorité Todoist', pointer: '/priority', as: 'text', labels: { '1': 'P4', '2': 'P3', '3': 'P2', '4': 'P1' } },
      { label: 'Échéance', pointer: '/due/date', as: 'date' },
      { label: 'Date limite', pointer: '/deadline/date', as: 'date' },
      { label: 'Étiquettes', pointer: '/labels', as: 'list' },
      { label: 'Mis à jour', pointer: '/updated_at', as: 'datetime' },
    ],
  },
  docsUrl: 'https://developer.todoist.com/api/v1/',
  checkedAgainst: 'client officiel de Todoist (Doist/todoist-sdk-typescript), lu le 2026-12-24 ; aucun compte réel essayé',
};
