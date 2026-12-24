/**
 * Descripteur **Redmine** (fiche CONN-S2b, UC-39) : liste des demandes d'une instance auto-hébergée, en lecture seule.
 * Établi d'après le code de Redmine (GPL v2, branche `master`, consulté le 2026-10-26 : `application_controller.rb`,
 * `issues_controller.rb`, `app/views/issues/index.api.rsb`) ; aucun Redmine réel n'a été essayé.
 *
 * - `GET <adresse de l'instance>/issues.json` ; l'API ne répond que si l'administrateur a activé « API REST »
 *   (`rest_api_enabled`) ; sans cela, 403.
 * - Clé d'API de la personne dans l'en-tête `X-Redmine-API-Key` (`tokenHeader`, CONN-S2c) : la clé reste dans le coffre
 *   du poste ; ni `?key=`, ni Basic avec la clé comme identifiant, ni `Authorization: Bearer` (lu comme jeton OAuth seulement).
 * - Pagination `offset` / `limit` (plafond 100) avec `total_count` dans le corps ; `sort=id` pour des pages stables.
 * - Filtre `status_id` : `*` (tous, valeur de départ ici ; Redmine ne rend que les ouvertes par défaut), `o`, `c` ;
 *   filtre `project_id` (identifiant ou numéro du projet Redmine).
 * - Les colonnes portent le nom des champs d'une action de Project OS (Titre, Statut, Priorité, Responsable, Début, Échéance) :
 *   les correspondances sont ainsi proposées d'office ; « Responsable » est la personne assignée dans Redmine.
 * - Aucun nom de statut ni de priorité n'est codé : les noms rendus par l'instance sont lus (ils sont modifiables par son
 *   administrateur) ; la correspondance avec les états du projet se règle à l'analyse.
 */
import type { RestSourceDescriptor } from '../descriptor';

export const REDMINE_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'redmine-issues',
  version: 1,
  label: 'Redmine : demandes',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de votre Redmine (par exemple https://redmine.mon-organisation.fr), sans « /issues.json ».' },
  auth: ['bearer'],
  tokenHint: 'Adresse de base : celle de votre Redmine (par exemple https://redmine.mon-organisation.fr). Jeton : votre clé d’API Redmine (Mon compte, Clé d’accès API) ; l’administrateur de l’instance doit avoir activé « API REST ». La lecture n’écrit rien dans Redmine ; le renvoi, à activer ensuite, demande des droits d’écriture.',
  tokenHeader: 'X-Redmine-API-Key',
  resource: {
    path: 'issues.json',
    params: [],
    query: { limit: '100', sort: 'id', status_id: '*' },
    filters: [
      { key: 'project_id', label: 'Projet Redmine (identifiant)', pattern: '[A-Za-z0-9_\\-]*' },
      { key: 'status_id', label: 'Statuts (* tous, o ouverts, c fermés)', pattern: '(?:\\*|o|c)?' },
    ],
  },
  pagination: { kind: 'offset-total', pageSize: 100, totalPointer: '/total_count' },
  records: {
    at: '/issues',
    id: '/id',
    columns: [
      { label: 'Titre', pointer: '/subject', as: 'text' },
      { label: 'Statut', pointer: '/status/name', as: 'text' },
      { label: 'Priorité', pointer: '/priority/name', as: 'text' },
      { label: 'Auteur', pointer: '/author/name', as: 'text' },
      { label: 'Responsable', pointer: '/assigned_to/name', as: 'text' },
      { label: 'Projet', pointer: '/project/name', as: 'text' },
      { label: 'Début', pointer: '/start_date', as: 'date' },
      { label: 'Échéance', pointer: '/due_date', as: 'date' },
      { label: 'Avancement (%)', pointer: '/done_ratio', as: 'text' },
      { label: 'Mis à jour', pointer: '/updated_on', as: 'datetime' },
    ],
  },
  docsUrl: 'https://www.redmine.org/projects/redmine/wiki/Rest_Issues',
  checkedAgainst: 'code de Redmine master (7.0.2 devel), lu le 2026-10-26 ; aucune instance réelle essayée',
};
