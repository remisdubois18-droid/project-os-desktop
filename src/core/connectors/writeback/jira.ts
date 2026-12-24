/**
 * Renvoi vers Jira Cloud (D-589). Lu le 2026-12-24 dans la description officielle de l'API v3
 * (https://dac-static.atlassian.com/cloud/jira/platform/swagger-v3.v3.json) :
 * - `PUT /rest/api/3/issue/{id}` `{ fields }` → 204 ; une transition y est ignorée ; droits « Browse projects », « Edit issues » ;
 * - `GET …/transitions` ne rend que les passages offerts à ce ticket et à ce compte ; `POST …/transitions` `{ transition: { id } }`
 *   → 204, droit « Transition issues » ;
 * - `POST /rest/api/3/issue` → 201 `{ id, key }`, droit « Create issues » ;
 * - `GET /rest/api/3/project/{clé}/statuses` : types de tickets du projet, chacun avec ses statuts.
 * Aucune révision n'est rendue par Jira : le ticket est relu juste avant l'envoi et comparé. La description (format ADF) n'est pas
 * lue par la source : elle n'est pas renvoyée.
 */
import { asList, at, changeOf, fieldsOf, labelsOf, textOf, type ColumnChange, type ToolStatus, type WritebackAdapter } from './types';

const ISSUE = ['rest', 'api', '3', 'issue'];
const FIELDS = {
  Titre: (c: ColumnChange) => ({ summary: c.text }),
  'Échéance': (c: ColumnChange) => ({ duedate: c.text || null }),
  'Étiquettes': (c: ColumnChange) => ({ labels: labelsOf(c.text) }),
};

export const jiraWriteback: WritebackAdapter = {
  tool: 'Jira',
  descriptors: ['jira-cloud-issues', 'jira-cloud-issues-jql'],
  id: /^[0-9]{1,20}$/,
  columns: [
    { column: 'Titre', kind: 'text' },
    { column: 'Statut', kind: 'status' },
    { column: 'Échéance', kind: 'date' },
    { column: 'Étiquettes', kind: 'labels' },
  ],
  notOffered: { Responsable: 'Jira demande un compte précis ; le nom affiché ne suffit pas pour le reconnaître.' },
  rights: 'Droits du compte dans le projet Jira : voir le projet, modifier les tickets, effectuer les transitions ; créer des tickets pour en ajouter.',
  guard: 'Jira ne donne pas de numéro de révision : le ticket est relu juste avant l’envoi.',
  read: (_ctx, id) => ({ method: 'GET', path: [...ISSUE, id], query: { fields: 'summary,status,labels,duedate,issuetype,project' } }),
  record: (body) => body,
  revision: () => null,
  optionRequests: (ctx) => [{ method: 'GET', path: ['rest', 'api', '3', 'project', ctx.params.projet ?? '', 'statuses'] }],
  parseOptions: ([body]) => {
    const types = asList(body);
    const statuses = new Map<string, ToolStatus>();
    for (const t of types) for (const s of asList(t.statuses)) {
      const name = textOf(s.name);
      if (name && !statuses.has(name)) statuses.set(name, { value: name, label: name, ref: textOf(s.id) });
    }
    return {
      statuses: [...statuses.values()],
      create: [{ key: 'type', label: 'Type des tickets créés', options: types.filter((t) => t.subtask !== true && textOf(t.id)).map((t) => ({ value: textOf(t.id), label: textOf(t.name) || textOf(t.id) })) }],
      cut: false,
    };
  },
  before: (_ctx, id, changes) => (changeOf(changes, 'Statut') ? { method: 'GET', path: [...ISSUE, id, 'transitions'] } : null),
  update: (_ctx, id, _raw, changes, extra) => {
    const { fields, columns } = fieldsOf(changes, FIELDS);
    const plan = { steps: columns.length ? [{ request: { method: 'PUT' as const, path: [...ISSUE, id], body: { fields } }, columns }] : [], refused: [] as { column: string; reason: string }[] };
    const status = changeOf(changes, 'Statut');
    if (!status) return plan;
    const offered = asList(at(extra, 'transitions')).filter((t) => t.isAvailable !== false && at(t.to, 'name') === status.text);
    // Un passage sans formulaire d'abord : un formulaire peut exiger des champs que Project OS ne connaît pas.
    const chosen = offered.find((t) => t.hasScreen !== true) ?? offered[0];
    if (!chosen || !textOf(chosen.id)) return { ...plan, refused: [{ column: 'Statut', reason: `Ce ticket n’offre aucun passage vers « ${status.text} » à cette connexion : changez-le dans Jira.` }] };
    return { ...plan, steps: [...plan.steps, { request: { method: 'POST', path: [...ISSUE, id, 'transitions'], body: { transition: { id: textOf(chosen.id) } } }, columns: ['Statut'] }] };
  },
  create: (ctx, changes, choices) => {
    const { fields, columns } = fieldsOf(changes, FIELDS);
    return { request: { method: 'POST', path: ISSUE, body: { fields: { project: { key: ctx.params.projet }, issuetype: { id: choices.type }, ...fields } } }, columns };
  },
};
