/**
 * Descripteur **OpenProject** (fiche CONN-S3b, UC-39) : liste des lots de travaux (« work packages ») d'une instance
 * auto-hébergée, en lecture seule. Établi d'après le code d'OpenProject (GPL v3, dépôt `opf/openproject`, branche `dev`,
 * consulté le 2026-10-26 : `lib/api/v3/work_packages/work_packages_api.rb`, `lib/api/decorators/offset_paginated_collection.rb`,
 * `lib/api/decorators/collection.rb`, `lib/api/decorators/query_params_representer.rb`,
 * `app/services/api/v3/work_package_collection_from_query_service.rb`, `lib/api/v3/work_packages/work_package_representer.rb`,
 * `lib_static/open_project/authentication/strategies/warden/user_basic_auth.rb` et `doorkeeper_oauth.rb`) ; aucun
 * OpenProject réel n'a été essayé.
 *
 * - `GET <adresse de l'instance>/api/v3/work_packages` ; réponse HAL : `total`, `pageSize`, `offset`, `_embedded.elements`.
 * - Pagination : dans OpenProject, `offset` est un **numéro de page** (à partir de 1), pas un décalage d'éléments : le genre
 *   `offset-total` du moteur (décalage + nombre de lignes lues) ne l'exprime pas. Le genre `odata-next-link` convient : la
 *   page suivante est l'adresse `_links.nextByOffset.href`, que le serveur donne seulement s'il reste des éléments, avec
 *   `pageSize` et `filters` repris. La taille demandée (100) est plafonnée par un réglage de l'instance ; le lien du serveur
 *   porte la taille retenue.
 * - Authentification : clé d'API de la personne en Basic avec l'identifiant littéral `apikey` (`UserBasicAuth`, réglage
 *   `apiv3_enable_basic_auth`). `Authorization: Bearer` n'est lu que comme jeton OAuth (`DoorkeeperOAuth`) : jamais employé ici.
 * - Requête de départ : tous les statuts (`status` `*`), tri par numéro ; sans `filters`, OpenProject ne rend que les lots
 *   ouverts. Le filtre facultatif `filters` (JSON d'OpenProject) remplace cette requête.
 * - Les colonnes portent le nom des champs d'une action de Project OS (Titre, Statut, Priorité, Responsable, Début,
 *   Échéance) : les correspondances sont proposées d'office. Un lot sans assigné rend `_links.assignee` sans `title`.
 * - Aucun nom de statut, de type ni de priorité n'est codé : ils sont lus de l'instance (modifiables par son administrateur).
 */
import type { RestSourceDescriptor } from '../descriptor';

export const OPENPROJECT_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'openproject-work-packages',
  version: 1,
  label: 'OpenProject : lots de travaux',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de votre OpenProject (par exemple https://openproject.mon-organisation.fr), sans « /api/v3 ».' },
  auth: ['basic'],
  tokenHint: 'Adresse de base : celle de votre OpenProject (par exemple https://openproject.mon-organisation.fr). Identifiant : le mot « apikey », tel quel. Jeton : votre clé d’API OpenProject (Mon compte, Jetons d’accès, Clé d’API) ; l’administrateur doit autoriser l’authentification Basic de l’API. La lecture n’écrit rien dans OpenProject ; le renvoi, à activer ensuite, demande des droits d’écriture.',
  resource: {
    path: 'api/v3/work_packages',
    params: [],
    query: { pageSize: '100', sortBy: '[["id","asc"]]', filters: '[{"status":{"operator":"*","values":[]}}]' },
    filters: [{ key: 'filters', label: 'Filtres OpenProject (JSON, facultatif ; remplace « tous les statuts »)', pattern: '[\\[\\]\\{\\}",:*A-Za-z0-9_ .\\-]*' }],
  },
  pagination: { kind: 'odata-next-link', pageSize: 100, nextLinkPointer: '/_links/nextByOffset/href' },
  records: {
    at: '/_embedded/elements',
    id: '/id',
    columns: [
      { label: 'Titre', pointer: '/subject', as: 'text' },
      { label: 'Statut', pointer: '/_links/status/title', as: 'text' },
      { label: 'Type', pointer: '/_links/type/title', as: 'text' },
      { label: 'Priorité', pointer: '/_links/priority/title', as: 'text' },
      { label: 'Auteur', pointer: '/_links/author/title', as: 'text' },
      { label: 'Responsable', pointer: '/_links/assignee/title', as: 'text' },
      { label: 'Projet', pointer: '/_links/project/title', as: 'text' },
      { label: 'Début', pointer: '/startDate', as: 'date' },
      { label: 'Échéance', pointer: '/dueDate', as: 'date' },
      { label: 'Avancement (%)', pointer: '/percentageDone', as: 'text' },
      { label: 'Mis à jour', pointer: '/updatedAt', as: 'datetime' },
    ],
  },
  docsUrl: 'https://www.openproject.org/docs/api/endpoints/work-packages/',
  checkedAgainst: 'code d’OpenProject branche dev, lu le 2026-10-26 ; aucune instance réelle essayée',
};
