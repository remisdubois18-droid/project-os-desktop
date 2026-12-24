/**
 * Descripteur **Jira Data Center** (D-585, UC-39) : tickets d'un projet d'un Jira installé sur site, en lecture seule. La
 * recherche de Jira Cloud (`jira.ts`) n'existe pas ici : autre adresse, autre pagination, autre jeton.
 *
 * - `GET <adresse de Jira>/rest/api/2/search` (page d'Atlassian sur `maxResults`, lue le 2026-12-24) ; décalage `startAt`,
 *   total dans la réponse. L'administrateur peut plafonner la page : le décalage avance du nombre de tickets reçus.
 * - Jeton d'accès personnel, `Authorization: Bearer`, depuis Jira 8.14 (page « Using personal access tokens », lue le même jour).
 * - Même projet exigé, même requête facultative et mêmes colonnes que Jira Cloud. Aucun Jira réel essayé.
 */
import type { RestSourceDescriptor } from '../descriptor';
import { JIRA_DESCRIPTOR } from './jira';

export const JIRA_DATA_CENTER_DESCRIPTOR: RestSourceDescriptor = {
  ...JIRA_DESCRIPTOR,
  id: 'jira-data-center-issues',
  version: 1,
  label: 'Jira Data Center : tickets d’un projet',
  baseUrl: { suggested: null, hint: 'Adresse de votre Jira (par exemple https://jira.mon-organisation.fr), sans « /rest/api/2 ».' },
  auth: ['bearer'],
  tokenHint: 'Jeton : un jeton d’accès personnel (dans Jira : votre photo, Profil, Jetons d’accès personnels, Créer un jeton). Jira 8.14 ou plus récent. Rien n’est écrit dans Jira.',
  resource: { ...JIRA_DESCRIPTOR.resource, path: 'rest/api/2/search' },
  pagination: { kind: 'offset-total', pageSize: 100, totalPointer: '/total', offsetParam: 'startAt' },
  docsUrl: 'https://developer.atlassian.com/server/jira/platform/rest/',
  checkedAgainst: 'documentation d’Atlassian (recherche, jetons d’accès personnels), lue le 2026-12-24 ; aucun Jira réel essayé',
};
