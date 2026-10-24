/**
 * Profil simulé **générique** d'une source REST (fiche `connecteurs-familles` §3.2, CF1a, point 12) : une liste de tickets
 * paginée par l'en-tête `Link` (RFC 8288), à la manière des forges courantes, sans reprendre l'API d'aucun outil réel.
 * Sert aux essais du moteur des sources entrantes (`tests/integration/connectors-rest.test.ts`) ; le descripteur d'essai
 * (`GENERIC_DESCRIPTOR`) n'est jamais livré avec l'application : il est injecté par le contexte de la règle d'usage.
 *
 * Route : `GET <base>/projects/<projet>/issues?page=<n>` ; un ticket porte `pull_request` s'il est une demande de fusion
 * (écartée par `skipIf`). Toute autre adresse sous la base répond `[]` (essais des échanges).
 */
import type { RestSourceDescriptor } from '../../../../src/core/connectors/descriptor';

export interface GenericIssue {
  iid: number | string;
  title: string;
  state: string;
  labels: string[];
  updated_at: string;
  web_url: string;
  pull_request?: { url: string };
}

/** Chemin de base de l'API simulée (sans « / » final, comme une adresse saisie). */
export const GENERIC_BASE_PATH = '/api/v4';
/** Projet par défaut des essais. */
export const GENERIC_PROJECT = 'equipe-essai';

export const GENERIC_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'essai-tickets',
  version: 1,
  label: 'Tickets d’essai (profil simulé générique)',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de l’API, par exemple https://outil.exemple.test/api/v4' },
  auth: ['bearer'],
  tokenHint: 'Jeton d’accès en lecture seule.',
  resource: {
    path: 'projects/{projet}/issues',
    params: [{ key: 'projet', label: 'Projet', pattern: '[a-z0-9][a-z0-9.\\-]*' }],
    query: { state: 'all', per_page: '100' },
    filters: [{ key: 'labels', label: 'Étiquette', pattern: '[a-z0-9\\-]*' }],
  },
  pagination: { kind: 'link-header', pageSize: 100 },
  records: {
    at: '',
    id: '/iid',
    skipIf: ['/pull_request'],
    columns: [
      { label: 'Titre', pointer: '/title', as: 'text' },
      { label: 'Statut', pointer: '/state', as: 'text' },
      { label: 'Étiquettes', pointer: '/labels', as: 'list' },
      { label: 'Mis à jour', pointer: '/updated_at', as: 'datetime' },
      { label: 'Adresse', pointer: '/web_url', as: 'url' },
    ],
  },
  docsUrl: 'https://outil.exemple.test/docs/issues',
  checkedAgainst: 'profil simulé générique du dépôt',
};

/** `n` tickets ouverts, identifiants 1 à n (ou à partir de `from`). */
export function genericIssues(n: number, from = 1): GenericIssue[] {
  return Array.from({ length: n }, (_, i) => {
    const iid = from + i;
    return { iid, title: `Ticket ${iid}`, state: 'opened', labels: [], updated_at: '2026-10-01T08:00:00Z', web_url: `https://outil.exemple.test/equipe/issues/${iid}` };
  });
}

/** Chemin de la liste d'un projet sous la base, ou `null`. */
export function genericProject(pathname: string): string | null {
  const m = new RegExp(`^${GENERIC_BASE_PATH}/projects/([^/]+)/issues$`).exec(pathname);
  return m ? decodeURIComponent(m[1]!) : null;
}
