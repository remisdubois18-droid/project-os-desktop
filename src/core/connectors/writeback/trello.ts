/**
 * Renvoi vers Trello (D-589). Lu le 2026-12-24 : https://developer.atlassian.com/cloud/trello/rest/api-group-cards/ —
 * `GET` et `PUT /1/cards/{id}` (`name`, `desc`, `idList`, `due`, `start`) → 200 ; `POST /1/cards` (`idList` exigé) → 200 ;
 * `GET /1/boards/{id}/lists` ; jeton avec les portées « read » et « write ». Aucune révision. Trello garde une heure avec
 * l'échéance : celle de la carte est conservée ; une échéance posée sur une carte sans date vaut midi (temps universel), pour
 * rester au même jour en Europe.
 */
import { asList, at, changeOf, fieldsOf, single, textOf, type ColumnChange, type WritebackAdapter } from './types';

const when = (day: string, now: unknown): string | null => (day === '' ? null : `${day}${/^\d{4}-\d{2}-\d{2}(T.+)$/.exec(textOf(now))?.[1] ?? 'T12:00:00.000Z'}`);
const fields = (raw: unknown) => ({
  Titre: (c: ColumnChange) => ({ name: c.text }),
  Description: (c: ColumnChange) => ({ desc: c.text }),
  'Liste (identifiant)': (c: ColumnChange) => ({ idList: c.text }),
  'Échéance': (c: ColumnChange) => ({ due: when(c.text, at(raw, 'due')) }),
  'Début': (c: ColumnChange) => ({ start: when(c.text, at(raw, 'start')) }),
});

export const trelloWriteback: WritebackAdapter = {
  tool: 'Trello',
  descriptors: ['trello-board-cards'],
  id: /^[A-Za-z0-9]{8,64}$/,
  columns: [
    { column: 'Titre', kind: 'text' },
    { column: 'Description', kind: 'longtext' },
    { column: 'Liste (identifiant)', kind: 'status' },
    { column: 'Début', kind: 'date' },
    { column: 'Échéance', kind: 'date' },
  ],
  notOffered: { 'Étiquettes': 'Une étiquette Trello est désignée par son numéro dans le tableau ; son nom peut manquer ou se répéter.' },
  rights: 'Jeton Trello créé avec les portées « read » et « write », pour un compte membre du tableau.',
  guard: 'Trello ne donne pas de numéro de révision : la carte est relue juste avant l’envoi.',
  read: (_ctx, id) => ({ method: 'GET', path: ['1', 'cards', id], query: { fields: 'name,desc,idList,due,start,closed' } }),
  record: (body) => body,
  revision: () => null,
  optionRequests: (ctx) => [{ method: 'GET', path: ['1', 'boards', ctx.params.board ?? '', 'lists'] }],
  parseOptions: ([lists]) => {
    const open = asList(lists).filter((l) => l.closed !== true && textOf(l.id)).map((l) => ({ value: textOf(l.id), label: textOf(l.name) || textOf(l.id) }));
    return { statuses: open.map((l) => ({ ...l, ref: l.value })), create: [{ key: 'list', label: 'Liste des cartes créées', options: open, unlessStatus: true }], cut: false };
  },
  update: (_ctx, id, raw, changes) => {
    const made = fieldsOf(changes, fields(raw));
    return single({ method: 'PUT', path: ['1', 'cards', id], body: made.fields }, made.columns);
  },
  create: (_ctx, changes, choices) => {
    const made = fieldsOf(changes, fields(null));
    return { request: { method: 'POST', path: ['1', 'cards'], body: { ...made.fields, idList: changeOf(changes, 'Liste (identifiant)')?.text || choices.list } }, columns: made.columns };
  },
};
