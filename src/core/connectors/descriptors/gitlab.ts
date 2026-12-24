/**
 * Descripteur **GitLab auto-hébergé** (fiche CONN-S3a, UC-39) : liste des tickets (« issues ») d'**un projet**, en lecture seule.
 * Établi d'après le code de GitLab (dépôt gitlabhq/gitlabhq, branche `master`, lu sur raw.githubusercontent.com le 2026-10-26 :
 * `lib/api/issues.rb`, `lib/gitlab/pagination/offset_header_builder.rb`, `config/initializers/kaminari_config.rb`,
 * `lib/api/entities/issue_basic.rb`, `lib/api/entities/issuable_entity.rb`, `lib/gitlab/auth/auth_finders.rb`) ; aucun GitLab
 * réel n'a été essayé. Non établi [N] : préfixe exact des jetons (`glpat-` cité en commentaire du code seulement), valeur du
 * plafond de `per_page` sur une instance dont l'administrateur a réglé la pagination.
 *
 * - `GET <adresse de l'instance>/api/v4/projects/{project}/issues` ; `{project}` = numéro du projet ou chemin complet
 *   (`groupe/projet`), encodé par le moteur (`groupe%2Fprojet`), comme l'exige GitLab. L'adresse de l'instance est saisie par
 *   le client : aucune adresse de gitlab.com n'est codée.
 * - Réponse : **tableau JSON à la racine** (`records.at` vaut `''`).
 * - Jeton d'accès (personnel, de projet ou de groupe) dans l'en-tête `PRIVATE-TOKEN` (`tokenHeader`, CONN-S2c) : il reste dans le
 *   coffre du poste ; ni `?private_token=` (accepté par GitLab, mais il se lirait dans les journaux), ni `Authorization`.
 * - Pagination par décalage : `per_page` plafonné à 100 (20 par défaut), en-tête `X-Next-Page` (vide sur la dernière page).
 * - Identifiant distant = `iid` (numéro du ticket dans le projet, celui que voient les utilisateurs, « #12 »). `id` est l'identifiant
 *   global de l'instance. La source est un seul projet : `iid` y est unique. Limite connue : un ticket déplacé vers un autre
 *   projet reçoit un nouvel `iid` et se lirait comme un nouveau ticket.
 * - Filtre `state` : `opened`, `closed`, `all` (valeurs lues dans `issues.rb` ; `all` par défaut côté GitLab, repris ici).
 * - Les colonnes portent le nom des champs d'une action de Project OS (Titre, Statut, Responsable, Début, Échéance…) ; le statut
 *   rendu est `opened` ou `closed` (valeurs fixées par GitLab) ; aucun nom d'étiquette n'est codé.
 */
import type { RestSourceDescriptor } from '../descriptor';

export const GITLAB_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'gitlab-project-issues',
  version: 1,
  label: 'GitLab : tickets d’un projet',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de votre GitLab (par exemple https://gitlab.mon-organisation.fr), sans « /api/v4 ».' },
  auth: ['bearer'],
  tokenHint: 'Adresse de base : celle de votre GitLab (par exemple https://gitlab.mon-organisation.fr). Jeton : un jeton d’accès personnel, de projet ou de groupe avec la portée « read_api » (Préférences, Jetons d’accès). La lecture n’écrit rien dans GitLab ; le renvoi, à activer ensuite, demande des droits d’écriture.',
  tokenHeader: 'PRIVATE-TOKEN',
  resource: {
    path: 'api/v4/projects/{project}/issues',
    params: [{ key: 'project', label: 'Projet GitLab (numéro ou chemin, par exemple groupe/projet)', pattern: '[A-Za-z0-9_.\\-]+(?:/[A-Za-z0-9_.\\-]+)*' }],
    query: { per_page: '100', order_by: 'created_at', sort: 'asc', state: 'all' },
    filters: [{ key: 'state', label: 'États (all tous, opened ouverts, closed fermés)', pattern: '(?:all|opened|closed)?' }],
  },
  pagination: { kind: 'next-page-header', pageSize: 100 },
  records: {
    at: '',
    id: '/iid',
    columns: [
      { label: 'Titre', pointer: '/title', as: 'text' },
      { label: 'Statut', pointer: '/state', as: 'text' },
      { label: 'Auteur', pointer: '/author/name', as: 'text' },
      { label: 'Responsable', pointer: '/assignee/name', as: 'text' },
      { label: 'Étiquettes', pointer: '/labels', as: 'list' },
      { label: 'Jalon', pointer: '/milestone/title', as: 'text' },
      { label: 'Début', pointer: '/start_date', as: 'date' },
      { label: 'Échéance', pointer: '/due_date', as: 'date' },
      { label: 'Mis à jour', pointer: '/updated_at', as: 'datetime' },
    ],
  },
  docsUrl: 'https://docs.gitlab.com/api/issues/',
  checkedAgainst: 'code de GitLab master (gitlabhq/gitlabhq), lu le 2026-10-26 ; aucune instance réelle essayée',
};
