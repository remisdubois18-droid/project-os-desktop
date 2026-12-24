/**
 * Renvoi vers GitHub (D-589). Lu le 2026-12-24 : https://docs.github.com/en/rest/issues/issues —
 * `PATCH /repos/{owner}/{repo}/issues/{n}` (`title`, `state`, `labels` et `assignees`, qui remplacent l'ensemble) ; sans droit
 * d'écriture sur le dépôt, étiquettes et responsables sont **ignorés sans erreur** : d'où la relecture ; `POST …/issues` → 201 ;
 * droit « Issues » en écriture pour un jeton à portée fine. Aucune révision. Pause d'une seconde entre deux écritures, prudente.
 */
import { at, changeOf, fieldsOf, labelsOf, single, type AdapterContext, type ColumnChange, type WritebackAdapter } from './types';

const issues = (ctx: AdapterContext) => ['repos', ctx.params.owner ?? '', ctx.params.repo ?? '', 'issues'];
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const FIELDS = {
  Titre: (c: ColumnChange) => ({ title: c.text }),
  Statut: (c: ColumnChange) => ({ state: c.text }),
  'Étiquettes': (c: ColumnChange) => ({ labels: labelsOf(c.text) }),
  Responsable: (c: ColumnChange) => ({ assignees: c.text ? [c.text] : [] }),
};

export const githubWriteback: WritebackAdapter = {
  tool: 'GitHub',
  descriptors: ['github-repo-issues'],
  id: /^[0-9]{1,20}$/,
  columns: [
    { column: 'Titre', kind: 'text' },
    { column: 'Statut', kind: 'status' },
    { column: 'Étiquettes', kind: 'labels' },
    { column: 'Responsable', kind: 'login' },
  ],
  notOffered: {},
  rights: 'Jeton à portée fine avec « Issues » en écriture sur ce dépôt, ou jeton classique avec la portée « repo ».',
  guard: 'GitHub ne donne pas de numéro de révision : le ticket est relu juste avant l’envoi.',
  pauseMs: 1000,
  read: (ctx, id) => ({ method: 'GET', path: [...issues(ctx), id] }),
  record: (body) => body,
  revision: () => null,
  optionRequests: () => [],
  parseOptions: () => ({ statuses: [{ value: 'open', label: 'Ouvert', ref: 'open' }, { value: 'closed', label: 'Fermé', ref: 'closed' }], create: [], cut: false }),
  update: (ctx, id, raw, changes) => {
    const who = changeOf(changes, 'Responsable');
    const several = at(raw, 'assignees');
    const reason = !who ? null : Array.isArray(several) && several.length > 1 ? 'Ce ticket a plusieurs responsables dans GitHub : les remplacer par un seul en retirerait.' : who.text && !LOGIN.test(who.text) ? 'La valeur n’est pas un identifiant GitHub : aucune personne n’est devinée.' : null;
    const { fields, columns } = fieldsOf(reason ? changes.filter((c) => c !== who) : changes, FIELDS);
    return { ...single({ method: 'PATCH', path: [...issues(ctx), id], body: fields }, columns), refused: reason ? [{ column: 'Responsable', reason }] : [] };
  },
  create: (ctx, changes) => {
    const { fields, columns } = fieldsOf(changes.filter((c) => c.column === 'Titre' || c.column === 'Étiquettes'), FIELDS);
    return { request: { method: 'POST', path: issues(ctx), body: fields }, columns };
  },
};
