/**
 * Descripteur **Azure DevOps Server** (fiche CONN-S3c-2, UC-39) : éléments de travail (« work items ») d'une collection
 * sur site, en lecture seule, par le **flux de rapport** (seul `GET` qui rende des éléments avec leurs champs sans liste
 * d'identifiants ni requête WIQL en `POST`). Le code du serveur est fermé : établi d'après les clients publics de Microsoft
 * lus sur `raw.githubusercontent.com` le 2026-10-26 (`azure-devops-rust-api` `main` `src/wit/mod.rs` et `models.rs` ;
 * `azure-devops-python-api` `dev` `v7_1` et `v7_0` ; `azure-devops-go-api` `dev` `v7` ; `azure-devops-mcp` `main`
 * `src/tools/work-items.ts`) ; aucun serveur réel n'a été essayé.
 *
 * - `GET <adresse de la collection>/{projet}/_apis/wit/reporting/workitemrevisions` ; réponse `{ values, continuationToken,
 *   isLastBatch, nextLink }`, chaque valeur porte `id`, `rev` et `fields` (champs nommés `System.…`). Le client Rust ne connaît
 *   que la forme avec projet ; ceux de Python et de Go rendent le projet facultatif (forme sans projet : modèle de route [N]) :
 *   le projet est donc un paramètre obligatoire du chemin.
 * - `includeLatestOnly=true` : une seule ligne par élément (sans cela, une ligne par révision) ; `fields` : seuls les champs
 *   lus ; `$maxPageSize` : taille de page demandée (plafond du serveur [N]).
 * - Pagination : `continuationToken` lu dans le corps, renvoyé en paramètre du même nom. La forme de la dernière page
 *   (jeton conservé ou non avec `isLastBatch`) est [N] : la lecture s'arrête sur une page vide ou sur un jeton déjà vu.
 * - `api-version` : `7.0` par défaut (envoyée par le client Python `v7_0` pour cette ressource ; `7.1-preview.2` par `v7_1` et
 *   Go) ; la correspondance entre les versions d'Azure DevOps Server et d'API est [N] : le filtre « Version de l'API » la règle.
 * - Authentification : jeton d'accès personnel (PAT) en Basic ; le jeton est le mot de passe, l'identifiant est quelconque
 *   mais non vide (exigé par le moteur). Ce que le serveur fait d'un identifiant est [N].
 * - Colonnes : champs de référence `System.…` lus dans les clients (Titre, État, Type, Assigné à, Créé par, Étiquettes,
 *   chemins de zone et d'itération, projet). Les champs de dates et d'échéance ne sont pas lus dans les sources : aucune
 *   colonne de date (noms [N]). Aucun nom d'état ni de type n'est codé : ceux du serveur sont lus (modifiables par processus).
 * - Le flux de rapport ne rend que les champs « rapportables » et demande des droits propres [N].
 */
import type { RestSourceDescriptor } from '../descriptor';

const FIELDS = ['System.Title', 'System.State', 'System.WorkItemType', 'System.AssignedTo', 'System.CreatedBy', 'System.Tags', 'System.AreaPath', 'System.IterationPath', 'System.TeamProject'];

export const AZURE_DEVOPS_SERVER_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'azure-devops-server-work-items',
  version: 1,
  label: 'Azure DevOps Server : éléments de travail',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de votre collection Azure DevOps Server (par exemple https://devops.mon-organisation.fr/tfs/MaCollection), sans le projet ni « /_apis ».' },
  auth: ['basic'],
  tokenHint: 'Adresse de base : celle de votre collection (par exemple https://devops.mon-organisation.fr/tfs/MaCollection). Identifiant : un mot quelconque non vide (par exemple « pat »). Jeton : votre jeton d’accès personnel (Paramètres utilisateur, Jetons d’accès personnels), en lecture des éléments de travail. La lecture n’écrit rien dans Azure DevOps ; le renvoi, à activer ensuite, demande des droits d’écriture.',
  resource: {
    path: '{project}/_apis/wit/reporting/workitemrevisions',
    params: [{ key: 'project', label: 'Projet (nom exact)', pattern: '[A-Za-z0-9À-ÿ_. \\-]+' }],
    query: { 'api-version': '7.0', includeLatestOnly: 'true', $maxPageSize: '200', fields: FIELDS.join(',') },
    filters: [
      { key: 'api-version', label: 'Version de l’API (par exemple 7.0, 6.0, 5.0)', pattern: '[0-9]{1,2}\\.[0-9](?:-preview(?:\\.[0-9]{1,2})?)?' },
      { key: 'types', label: 'Types d’éléments (séparés par des virgules, facultatif)', pattern: '[A-Za-z0-9À-ÿ_. ,\\-]*' },
    ],
  },
  pagination: { kind: 'body-cursor', pageSize: 200, cursorPointer: '/continuationToken' },
  records: {
    at: '/values',
    id: '/id',
    columns: [
      { label: 'Titre', pointer: '/fields/System.Title', as: 'text' },
      { label: 'Statut', pointer: '/fields/System.State', as: 'text' },
      { label: 'Type', pointer: '/fields/System.WorkItemType', as: 'text' },
      { label: 'Responsable', pointer: '/fields/System.AssignedTo', as: 'text' },
      { label: 'Auteur', pointer: '/fields/System.CreatedBy', as: 'text' },
      { label: 'Étiquettes', pointer: '/fields/System.Tags', as: 'text' },
      { label: 'Zone', pointer: '/fields/System.AreaPath', as: 'text' },
      { label: 'Itération', pointer: '/fields/System.IterationPath', as: 'text' },
      { label: 'Projet', pointer: '/fields/System.TeamProject', as: 'text' },
    ],
  },
  docsUrl: 'https://github.com/microsoft/azure-devops-rust-api',
  checkedAgainst: 'clients publics de Microsoft (rust, python, go, mcp) lus le 2026-10-26 ; aucun serveur réel essayé',
};
