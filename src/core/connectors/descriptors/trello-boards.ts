/**
 * Descripteur **Trello : tableaux du compte** (fiche CONN-JT2, UC-39), en lecture seule : `GET 1/members/me/boards` [H],
 * tableau JSON à la racine ; « me » désigne le compte du jeton [H]. Sert surtout à trouver l'identifiant d'un tableau
 * (colonne « Identifiant court »). Authentification, hypothèses [H] et limites : voir `trello-cards.ts`. Tableaux fermés
 * écartés (`skipIf`).
 */
import type { RestSourceDescriptor } from '../descriptor';
import { TRELLO_BASE_URL, TRELLO_CHECKED, TRELLO_DOCS, TRELLO_TOKEN_HINT } from './trello-cards';

export const TRELLO_BOARDS_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'trello-boards',
  version: 1,
  label: 'Trello : tableaux du compte',
  family: 'Gestion de projet',
  baseUrl: TRELLO_BASE_URL,
  auth: ['key-token'],
  tokenHint: TRELLO_TOKEN_HINT,
  resource: {
    path: '1/members/me/boards',
    params: [],
    query: { fields: 'name,desc,url,shortLink,closed,dateLastActivity' },
  },
  pagination: { kind: 'link-header', pageSize: 1000, fullPageIsNotEnd: true },
  records: {
    at: '',
    id: '/id',
    skipIf: ['/closed'],
    columns: [
      { label: 'Titre', pointer: '/name', as: 'text' },
      { label: 'Description', pointer: '/desc', as: 'text' },
      { label: 'Adresse', pointer: '/url', as: 'url' },
      { label: 'Identifiant court', pointer: '/shortLink', as: 'text' },
      { label: 'Dernière activité', pointer: '/dateLastActivity', as: 'datetime' },
    ],
  },
  docsUrl: TRELLO_DOCS,
  checkedAgainst: TRELLO_CHECKED,
};
