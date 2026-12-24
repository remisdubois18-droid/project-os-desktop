/**
 * Descripteur **Trello : cartes d'un tableau** (fiche CONN-JT2, UC-39), en lecture seule.
 * Établi **sans avoir pu ouvrir la documentation d'Atlassian** depuis la session (accès web refusé le 2026-11-18) : chaque
 * point marqué [H] est une hypothèse à confirmer lors de l'essai réel du propriétaire sur un compte gratuit. Aucun compte
 * Trello réel n'a été essayé.
 *
 * - `GET <adresse de l'API>/1/boards/{board}/cards` [H] ; adresse suggérée `https://api.trello.com`. La réponse est un
 *   **tableau JSON à la racine** (`records.at = ''`) [H].
 * - « Tableau Trello » : l'identifiant court de l'adresse du tableau (`https://trello.com/b/<identifiant>/<nom>`) ou son
 *   identifiant long [H] ; lettres et chiffres seulement. Le descripteur « Trello : tableaux du compte » les donne.
 * - Authentification **« clé et jeton »** (`key-token`) : la clé d'API (celle d'un « Power-Up » de l'espace de travail
 *   Trello) et le jeton de la personne sont gardés ensemble dans le coffre du poste et partent dans l'en-tête
 *   `Authorization: OAuth oauth_consumer_key="<clé>", oauth_token="<jeton>"` [H], composé par l'échange
 *   (`key-token.ts`) ; **jamais** `?key=…&token=…` dans l'adresse, jamais dans ce descripteur.
 * - `fields` : seuls les champs lus par les colonnes sont demandés, plus `closed` [H].
 * - Cartes archivées (`closed`) : non rendues par défaut par Trello [H] ; écartées ici de toute façon (`skipIf`).
 * - **Liste** : une carte ne porte que l'identifiant de sa liste (`idList`), pas son nom ; le moteur ne joint pas deux
 *   ressources. La colonne « Liste (identifiant) » se relie au statut par une correspondance de valeurs ; le descripteur
 *   « Trello : listes d'un tableau » donne le nom de chaque identifiant. Limite écrite au guide.
 * - **Pagination** : aucune. [H] Trello rendrait toutes les cartes ouvertes d'un tableau en une réponse, mais un plafond
 *   (1 000 ? [H]) n'est pas exclu, et la pagination de Trello (`limit`, `before`) n'est exprimée par aucun genre du moteur.
 *   `link-header` est déclaré parce qu'un genre est obligatoire : sans en-tête `Link`, la lecture s'arrête après la
 *   première réponse. Drapeau `fullPageIsNotEnd` (relance 1, D-JT2-2) : une réponse qui atteint `pageSize` (1 000,
 *   cartes archivées comprises) sans page suivante est **refusée** (« lecture peut-être incomplète »), jamais présentée
 *   comme complète. Limite restante, écrite au guide : un plafond réel inférieur à 1 000 ne serait pas détecté.
 * - Échéance et début : dates rendues par Trello en temps universel [H] ; la colonne garde le jour de cette forme (une
 *   échéance de fin de soirée, heure de Paris, peut ainsi tomber la veille ou le lendemain). Limite écrite.
 * - Étiquettes : les noms seulement ; une étiquette sans nom (couleur seule) n'est pas lue.
 */
import type { RestSourceDescriptor } from '../descriptor';

export const TRELLO_TOKEN_HINT =
  'Clé d’API : celle d’un « Power-Up » de votre espace de travail Trello (page d’administration des Power-Ups). Jeton : créé depuis cette même page pour votre compte, en lecture. Les deux restent dans le coffre du poste ; la lecture n’écrit rien dans Trello. Le renvoi des cartes, à activer ensuite, demande un jeton en écriture.';
export const TRELLO_BASE_URL = { suggested: 'https://api.trello.com', hint: 'Adresse de l’API Trello : https://api.trello.com (sans « /1 »).' };
export const TRELLO_BOARD_PARAM = { key: 'board', label: 'Tableau Trello (identifiant de l’adresse du tableau : trello.com/b/IDENTIFIANT/nom)', pattern: '[A-Za-z0-9]{8,32}' };
export const TRELLO_DOCS = 'https://developer.atlassian.com/cloud/trello/rest/';
export const TRELLO_CHECKED = 'documentation d’Atlassian non ouverte (accès web refusé le 2026-11-18) : forme supposée ; aucun compte réel essayé';

export const TRELLO_CARDS_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'trello-board-cards',
  version: 1,
  label: 'Trello : cartes d’un tableau',
  family: 'Gestion de projet',
  baseUrl: TRELLO_BASE_URL,
  auth: ['key-token'],
  tokenHint: TRELLO_TOKEN_HINT,
  resource: {
    path: '1/boards/{board}/cards',
    params: [TRELLO_BOARD_PARAM],
    query: { fields: 'name,desc,idList,due,dueComplete,start,closed,dateLastActivity,labels,shortUrl' },
  },
  pagination: { kind: 'link-header', pageSize: 1000, fullPageIsNotEnd: true },
  records: {
    at: '',
    id: '/id',
    skipIf: ['/closed'],
    columns: [
      { label: 'Titre', pointer: '/name', as: 'text' },
      { label: 'Description', pointer: '/desc', as: 'text' },
      { label: 'Liste (identifiant)', pointer: '/idList', as: 'text' },
      { label: 'Échéance', pointer: '/due', as: 'date' },
      { label: 'Échéance tenue', pointer: '/dueComplete', as: 'text' },
      { label: 'Début', pointer: '/start', as: 'date' },
      { label: 'Étiquettes', pointer: '/labels', as: 'list', listItem: '/name' },
      { label: 'Adresse', pointer: '/shortUrl', as: 'url' },
      { label: 'Dernière activité', pointer: '/dateLastActivity', as: 'datetime' },
    ],
  },
  docsUrl: TRELLO_DOCS,
  checkedAgainst: TRELLO_CHECKED,
};
