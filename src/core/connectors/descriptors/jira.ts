/**
 * Descripteurs **Jira Cloud** (fiches CONN-JT puis CONN-JT2, UC-39) : recherche de tickets d'un projet d'un site Jira Cloud,
 * en lecture seule.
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
 * - **Projet exigé** (réponse du propriétaire du 2026-11-18, D-255 ; fiche CONN-JT2) : le paramètre « Projet Jira » (clé
 *   du projet) est obligatoire ; la requête envoyée est `project = "{projet}" ORDER BY created ASC`. Une connexion sans
 *   projet est refusée par la règle d'usage avant toute requête (`sourceValuesProblem`). Le motif de la clé (majuscule,
 *   puis majuscules, chiffres ou « _ », 2 à 10 caractères [H : forme par défaut d'un site, modifiable par son
 *   administrateur]) n'admet ni guillemet, ni espace, ni parenthèse : aucune injection dans la JQL. Le projet borne la
 *   requête (une JQL sans restriction serait refusée par cette recherche [H]) : la borne par date de la version 1 a disparu.
 * - **Requête JQL facultative** : second descripteur `jira-cloud-issues-jql` (même lecture, mêmes colonnes), dont le
 *   paramètre « Requête JQL » **s'ajoute** au projet : `project = "{projet}" AND ({requete}) ORDER BY created ASC` (choix
 *   d'attente de l'orchestrateur, question Q-JT2-1 de la fiche CONN-JT2 : la lecture reste dans le projet choisi). Le
 *   moteur ne sait pas rendre facultatif un fragment de requête : d'où deux descripteurs plutôt qu'un filtre. Motif de la
 *   requête saisie (`JQL_ADDED`) : pas les mots `ORDER BY` (toute casse, même entre guillemets ; « border by » est admis) ;
 *   parenthèses équilibrées (trois niveaux au plus) ; texte entre guillemets doubles seulement, où tout est admis
 *   (apostrophe comprise) sauf guillemet double, parenthèse et barre oblique inverse ; ni apostrophe ni barre oblique
 *   inverse ailleurs. Ainsi une parenthèse saisie ne peut pas fermer celle qui enferme la requête, et la requête ne sort pas du
 *   projet [H : règles de citation de JQL non lues à la source].
 * - Version 2 (CONN-JT2) : une connexion réglée en version 1 reçoit « Le connecteur a changé » et se règle de nouveau
 *   (Modifier : saisir le projet ; le formulaire n'envoie que les valeurs déclarées ici, l'ancien filtre « jql » n'est pas repris).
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

/** Texte hors parenthèses d'une requête saisie : tout caractère sauf parenthèse, guillemet, apostrophe et « \\ », ou un texte entre guillemets doubles sans parenthèse ni « \\ ». */
const JQL_TEXT = String.raw`[^\(\)"'\\]|"[^"\(\)\\]*"`;
/** Requête JQL ajoutée au projet : sans les mots `ORDER BY`, parenthèses équilibrées sur trois niveaux au plus (voir l'en-tête). */
export const JQL_ADDED = String.raw`(?![\s\S]*\b[Oo][Rr][Dd][Ee][Rr]\s+[Bb][Yy]\b)(?:${JQL_TEXT}|\((?:${JQL_TEXT}|\((?:${JQL_TEXT}|\((?:${JQL_TEXT})*\))*\))*\))+`;

const PROJECT = { key: 'projet', label: 'Projet Jira (clé, par exemple ABC)', pattern: '[A-Z][A-Z0-9_]{1,9}' };
const FIELDS = 'summary,status,issuetype,priority,reporter,assignee,project,labels,duedate,updated';

export const JIRA_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'jira-cloud-issues',
  version: 2,
  label: 'Jira Cloud : tickets d’un projet',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de votre site Jira Cloud (par exemple https://mon-organisation.atlassian.net), sans « /rest/api/3 ».' },
  auth: ['basic'],
  tokenHint: 'Identifiant : l’adresse électronique de votre compte Atlassian. Jeton : un jeton d’API créé dans les réglages de sécurité de votre compte Atlassian (pas votre mot de passe). La lecture n’écrit rien dans Jira ; le renvoi, à activer ensuite, demande des droits d’écriture.',
  resource: {
    path: 'rest/api/3/search/jql',
    params: [PROJECT],
    query: { jql: 'project = "{projet}" ORDER BY created ASC', fields: FIELDS, maxResults: '100' },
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

/** Même lecture que `JIRA_DESCRIPTOR`, avec une requête JQL saisie qui s'ajoute au projet (voir l'en-tête). */
export const JIRA_JQL_DESCRIPTOR: RestSourceDescriptor = {
  ...JIRA_DESCRIPTOR,
  id: 'jira-cloud-issues-jql',
  version: 1,
  label: 'Jira Cloud : tickets d’un projet, filtrés par une requête JQL',
  resource: {
    path: JIRA_DESCRIPTOR.resource.path,
    params: [PROJECT, { key: 'requete', label: 'Requête JQL ajoutée au projet (sans ORDER BY ; parenthèses équilibrées ; guillemets doubles)', pattern: JQL_ADDED }],
    query: { jql: 'project = "{projet}" AND ({requete}) ORDER BY created ASC', fields: FIELDS, maxResults: '100' },
  },
};
