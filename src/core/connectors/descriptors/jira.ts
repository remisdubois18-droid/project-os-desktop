/**
 * Descripteur **Jira Cloud** (fiche CONN-JT, UC-39) : recherche de tickets d'un site Jira Cloud, en lecture seule.
 * Établi **sans avoir pu ouvrir la documentation d'Atlassian** depuis la session (accès web refusé le 2026-11-18 ; seuls des
 * extraits de recherche et de forums ont été lus) : chaque point marqué [H] est à confirmer lors de l'essai réel du
 * propriétaire sur un compte gratuit. Aucun Jira réel n'a été essayé.
 *
 * - `GET <adresse du site>/rest/api/3/search/jql` (recherche « améliorée » qui remplace `/rest/api/3/search`, retirée par
 *   Atlassian ; [H] pour la date exacte du retrait). L'adresse du site est saisie par le client (`https://<site>.atlassian.net`) :
 *   aucune adresse n'est codée.
 * - Authentification **Basic** : identifiant = adresse électronique du compte Atlassian, secret = **jeton d'API** (créé dans
 *   les réglages du compte Atlassian), gardé dans le coffre du poste ; jamais dans l'adresse. `Bearer` n'est pas offert : Jira
 *   Cloud le réserve aux jetons OAuth [H].
 * - Pagination par **curseur dans le corps** : `nextPageToken`, absent sur la dernière page (`isLast` vrai) ; renvoyé tel quel
 *   en paramètre `nextPageToken`. `maxResults` = 100 [H : plafond réel selon les champs demandés].
 * - `fields` : seuls les champs lus par les colonnes sont demandés (sans `fields`, Jira ne rend que l'identifiant [H]).
 * - **JQL bornée** exigée par cette recherche [H] : la requête par défaut borne sur la date de création
 *   (`created >= "1970-01-01"`), ce qui lit tous les tickets visibles du compte ; le filtre « Requête JQL » la remplace
 *   (par exemple `project = ABC ORDER BY created ASC`). Une JQL non bornée est refusée par Jira (400) et l'écran le dit.
 *   Le descripteur v1 ne sait pas substituer une valeur dans la requête : un paramètre « Projet » qui fabriquerait
 *   `project = "{clé}"` est demandé au coordinateur (fiche CONN-JT).
 * - Identifiant distant = `id` (numéro interne, stable même si le ticket change de projet) ; la clé visible (« ABC-12 ») est
 *   la colonne « Clé ».
 * - Les colonnes portent le nom des champs d'une action de Project OS (Titre, Statut, Responsable, Échéance…) :
 *   les correspondances sont proposées d'office. Exception : « Priorité Jira », nommée ainsi pour **ne pas** être reliée
 *   d'office à la priorité de l'action — les priorités d'un site Jira ne sont jamais des valeurs de la méthode et toutes les
 *   lignes seraient refusées (décision réversible de l'orchestrateur, relance 1 de CONN-JT). Aucun nom de statut, de type ni de priorité n'est codé : ils sont lus (un
 *   administrateur de site les modifie) ; « Catégorie de statut » rend la clé fixée par Jira (`new`, `indeterminate`, `done`).
 * - Description non lue : en API v3 elle est au format riche d'Atlassian (ADF), pas du texte.
 */
import type { RestSourceDescriptor } from '../descriptor';

export const JIRA_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'jira-cloud-issues',
  version: 1,
  label: 'Jira Cloud : tickets',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de votre site Jira Cloud (par exemple https://mon-organisation.atlassian.net), sans « /rest/api/3 ».' },
  auth: ['basic'],
  tokenHint: 'Identifiant : l’adresse électronique de votre compte Atlassian. Jeton : un jeton d’API créé dans les réglages de sécurité de votre compte Atlassian (pas votre mot de passe). Rien n’est renvoyé à Jira.',
  resource: {
    path: 'rest/api/3/search/jql',
    params: [],
    query: {
      jql: 'created >= "1970-01-01" ORDER BY created ASC',
      fields: 'summary,status,issuetype,priority,reporter,assignee,project,labels,duedate,updated',
      maxResults: '100',
    },
    filters: [{ key: 'jql', label: 'Requête JQL (par exemple project = ABC ORDER BY created ASC)', pattern: '[^\\r\\n]{0,1000}' }],
  },
  pagination: { kind: 'body-cursor', pageSize: 100, cursorPointer: '/nextPageToken', cursorParam: 'nextPageToken' },
  records: {
    at: '/issues',
    id: '/id',
    columns: [
      { label: 'Clé', pointer: '/key', as: 'text' },
      { label: 'Titre', pointer: '/fields/summary', as: 'text' },
      { label: 'Statut', pointer: '/fields/status/name', as: 'text' },
      { label: 'Catégorie de statut', pointer: '/fields/status/statusCategory/key', as: 'text' },
      { label: 'Type', pointer: '/fields/issuetype/name', as: 'text' },
      { label: 'Priorité Jira', pointer: '/fields/priority/name', as: 'text' },
      { label: 'Auteur', pointer: '/fields/reporter/displayName', as: 'text' },
      { label: 'Responsable', pointer: '/fields/assignee/displayName', as: 'text' },
      { label: 'Projet', pointer: '/fields/project/key', as: 'text' },
      { label: 'Étiquettes', pointer: '/fields/labels', as: 'list' },
      { label: 'Échéance', pointer: '/fields/duedate', as: 'date' },
      { label: 'Mis à jour', pointer: '/fields/updated', as: 'datetime' },
    ],
  },
  docsUrl: 'https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/',
  checkedAgainst: 'extraits de recherche et de forums lus le 2026-11-18 (documentation d’Atlassian non ouverte) ; aucun site réel essayé',
};
