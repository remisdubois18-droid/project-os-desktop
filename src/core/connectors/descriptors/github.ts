/**
 * Descripteur **GitHub** (CF-FINALISATION T3, UC-39, cible D-39) : liste des tickets (« issues ») d'**un dépôt**, en lecture
 * seule, pour github.com et GitHub Enterprise Server. Établi d'après la documentation publique de l'API REST de GitHub
 * (« List repository issues », « Using pagination in the REST API », « Rate limits for the REST API », « Authenticating to the
 * REST API », « API Versions ») ; aucun GitHub réel n'a été essayé (serveur simulé seulement). Non établi [N] : comportement
 * exact d'une instance Enterprise Server d'une version ancienne face à l'en-tête de version d'API.
 *
 * - `GET <racine de l'API>/repos/{owner}/{repo}/issues`. La racine est saisie par le client : `https://api.github.com` pour
 *   github.com (proposée), `https://<instance>/api/v3` pour Enterprise Server. Le chemin est **relatif** : aucun `/api/v3`
 *   n'est codé (il serait doublé ou faux sur github.com).
 * - Réponse : **tableau JSON à la racine** (`records.at` vaut `''`). GitHub y mêle les **demandes de fusion** (clé
 *   `pull_request`) : elles sont écartées (`skipIf`), sans arrêter la pagination.
 * - Jeton (classique ou à portée fine, lecture des tickets) dans `Authorization: Bearer` : il reste dans le coffre du poste.
 * - Pagination par l'en-tête `Link` (`rel="next"`) ; GitHub y donne une adresse de la forme `…/repositories/<id>/issues?page=2`,
 *   suivie telle quelle, contrôlée par l'échange avant l'envoi (même origine, sous la racine saisie). `per_page` plafonné à 100.
 *   Redirections jamais suivies (dépôt renommé : refus lisible).
 * - Identifiant distant = `number` (numéro du ticket dans le dépôt, « #12 »). Limite connue : un ticket transféré vers un autre
 *   dépôt y reçoit un autre numéro et se lirait comme un nouveau ticket.
 * - Filtre `state` : `open`, `closed`, `all` (`all` retenu ici ; GitHub rend `open` par défaut).
 * - Les tickets GitHub n'ont pas d'échéance : aucune colonne « Échéance » (l'échéance d'un jalon n'est pas celle du ticket).
 */
import type { RestSourceDescriptor } from '../descriptor';

export const GITHUB_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'github-repo-issues',
  version: 1,
  label: 'GitHub : tickets d’un dépôt',
  family: 'Développement',
  alsoFamilies: ['Gestion de projet'],
  baseUrl: {
    suggested: 'https://api.github.com',
    hint: 'Racine de l’API : https://api.github.com pour github.com, ou https://votre-instance/api/v3 pour GitHub Enterprise Server.',
  },
  auth: ['bearer'],
  tokenHint: 'Jeton d’accès personnel (à portée fine : lecture des tickets du dépôt ; ou classique : portée « repo » pour un dépôt privé). Paramètres, Developer settings. La lecture n’écrit rien dans GitHub ; le renvoi, à activer ensuite, demande des droits d’écriture.',
  headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Project-OS-Desktop' },
  resource: {
    path: 'repos/{owner}/{repo}/issues',
    params: [
      { key: 'owner', label: 'Propriétaire du dépôt (compte ou organisation)', pattern: '[A-Za-z0-9](?:[A-Za-z0-9\\-]{0,38})' },
      { key: 'repo', label: 'Nom du dépôt', pattern: '[A-Za-z0-9_.\\-]{1,100}' },
    ],
    query: { per_page: '100', state: 'all', sort: 'created', direction: 'asc' },
    filters: [{ key: 'state', label: 'États (all tous, open ouverts, closed fermés)', pattern: '(?:all|open|closed)?' }],
  },
  pagination: { kind: 'link-header', pageSize: 100 },
  records: {
    at: '',
    id: '/number',
    skipIf: ['/pull_request'],
    columns: [
      { label: 'Titre', pointer: '/title', as: 'text' },
      { label: 'Statut', pointer: '/state', as: 'text' },
      { label: 'Auteur', pointer: '/user/login', as: 'text' },
      { label: 'Responsable', pointer: '/assignee/login', as: 'text' },
      { label: 'Étiquettes', pointer: '/labels', as: 'list', listItem: '/name' },
      { label: 'Jalon', pointer: '/milestone/title', as: 'text' },
      { label: 'Mis à jour', pointer: '/updated_at', as: 'datetime' },
      { label: 'Fermé le', pointer: '/closed_at', as: 'datetime' },
      { label: 'Adresse', pointer: '/html_url', as: 'url' },
    ],
  },
  docsUrl: 'https://docs.github.com/rest/issues/issues#list-repository-issues',
  checkedAgainst: 'documentation publique de l’API REST de GitHub (version 2022-11-28), lue le 2026-12-05 ; aucune instance réelle essayée',
};
