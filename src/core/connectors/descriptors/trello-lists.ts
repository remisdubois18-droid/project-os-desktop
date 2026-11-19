/**
 * Descripteur **Trello : listes d'un tableau** (fiche CONN-JT2, UC-39), en lecture seule : `GET 1/boards/{board}/lists`
 * [H], tableau JSON à la racine. Sert surtout à lire le **nom** de chaque liste en face de son identifiant (colonne
 * « Identifiant » du tableau lu), que les cartes portent seul. Authentification, hypothèses [H] et limites : voir
 * `trello-cards.ts`. Listes archivées écartées (`skipIf`).
 */
import type { RestSourceDescriptor } from '../descriptor';
import { TRELLO_BASE_URL, TRELLO_BOARD_PARAM, TRELLO_CHECKED, TRELLO_DOCS, TRELLO_TOKEN_HINT } from './trello-cards';

export const TRELLO_LISTS_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'trello-board-lists',
  version: 1,
  label: 'Trello : listes d’un tableau',
  family: 'Gestion de projet',
  baseUrl: TRELLO_BASE_URL,
  auth: ['key-token'],
  tokenHint: TRELLO_TOKEN_HINT,
  resource: {
    path: '1/boards/{board}/lists',
    params: [TRELLO_BOARD_PARAM],
    query: { fields: 'name,closed,idBoard,pos' },
  },
  pagination: { kind: 'link-header', pageSize: 1000, fullPageIsNotEnd: true },
  records: {
    at: '',
    id: '/id',
    skipIf: ['/closed'],
    columns: [
      { label: 'Titre', pointer: '/name', as: 'text' },
      { label: 'Tableau (identifiant)', pointer: '/idBoard', as: 'text' },
      { label: 'Position', pointer: '/pos', as: 'text' },
    ],
  },
  docsUrl: TRELLO_DOCS,
  checkedAgainst: TRELLO_CHECKED,
};
