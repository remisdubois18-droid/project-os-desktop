/**
 * Renvoi vers Redmine (D-589). Lu le 2026-12-24 : https://www.redmine.org/projects/redmine/wiki/Rest_Issues, Rest_api et
 * Rest_IssueStatuses — `GET /issues/{id}.json?include=allowed_statuses` (5.0 ou plus récent), `PUT /issues/{id}.json`
 * `{ issue: { subject, start_date, due_date, status_id } }` → 204, `POST /issues.json` → 201, 422 pour une valeur refusée.
 * Un champ que le compte ne peut pas changer est **ignoré sans erreur** : d'où la relecture après chaque envoi. Aucune révision.
 */
import { asList, at, changeOf, fieldsOf, single, textOf, type ColumnChange, type WritebackAdapter } from './types';

const FIELDS = {
  Titre: (c: ColumnChange) => ({ subject: c.text }),
  'Début': (c: ColumnChange) => ({ start_date: c.text }),
  'Échéance': (c: ColumnChange) => ({ due_date: c.text }),
  Statut: (c: ColumnChange) => ({ status_id: Number(c.ref) }),
};
const options = (list: unknown) => asList(list).filter((e) => textOf(e.id)).map((e) => ({ value: textOf(e.id), label: textOf(e.name) || textOf(e.id) }));

export const redmineWriteback: WritebackAdapter = {
  tool: 'Redmine',
  descriptors: ['redmine-issues'],
  id: /^[0-9]{1,20}$/,
  columns: [
    { column: 'Titre', kind: 'text' },
    { column: 'Statut', kind: 'status' },
    { column: 'Début', kind: 'date' },
    { column: 'Échéance', kind: 'date' },
  ],
  notOffered: { Responsable: 'Redmine demande le numéro d’un compte ; le nom affiché ne suffit pas pour le reconnaître.' },
  rights: 'Droits du compte dans le projet Redmine : modifier les demandes, avec un passage de statut permis à son rôle ; en ajouter pour en créer.',
  guard: 'Redmine ne donne pas de numéro de révision : la demande est relue juste avant l’envoi.',
  read: (_ctx, id) => ({ method: 'GET', path: ['issues', `${id}.json`], query: { include: 'allowed_statuses' } }),
  record: (body) => at(body, 'issue'),
  revision: () => null,
  optionRequests: () => [
    { method: 'GET', path: ['issue_statuses.json'] },
    { method: 'GET', path: ['projects.json'], query: { limit: '100' } },
    { method: 'GET', path: ['trackers.json'] },
  ],
  parseOptions: ([statuses, projects, trackers]) => ({
    statuses: options(at(statuses, 'issue_statuses')).map((o) => ({ value: o.label, label: o.label, ref: o.value })),
    create: [
      { key: 'project', label: 'Projet des demandes créées', options: options(at(projects, 'projects')) },
      { key: 'tracker', label: 'Type des demandes créées', options: options(at(trackers, 'trackers')) },
    ],
    cut: Number(at(projects, 'total_count') ?? 0) > asList(at(projects, 'projects')).length,
  }),
  update: (_ctx, id, raw, changes) => {
    const status = changeOf(changes, 'Statut');
    const allowed = at(raw, 'allowed_statuses');
    // Avant Redmine 5.0, la liste manque : l'envoi est tenté et la relecture dit ce qui a été retenu.
    const forbidden = !!status && Array.isArray(allowed) && !asList(allowed).some((s) => textOf(s.id) === status.ref);
    const { fields, columns } = fieldsOf(forbidden ? changes.filter((c) => c !== status) : changes, FIELDS);
    return { ...single({ method: 'PUT', path: ['issues', `${id}.json`], body: { issue: fields } }, columns), refused: forbidden ? [{ column: 'Statut', reason: `Redmine n’offre pas le passage vers « ${status.text} » à cette connexion pour cette demande.` }] : [] };
  },
  create: (_ctx, changes, choices) => {
    const { fields, columns } = fieldsOf(changes.filter((c) => c.column !== 'Statut'), FIELDS);
    return { request: { method: 'POST', path: ['issues.json'], body: { issue: { project_id: Number(choices.project), tracker_id: Number(choices.tracker), ...fields } } }, columns };
  },
};
