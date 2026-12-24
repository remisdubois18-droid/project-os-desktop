/**
 * Renvoi vers Azure DevOps Server (D-589). Lu le 2026-12-24 (version 7.1 de la documentation, learn.microsoft.com, « Work Items »
 * `update` et `create`, « Work Item Types » `list`, « Work Item Type States » `list`) : `PATCH {projet}/_apis/wit/workitems/{id}`
 * en `application/json-patch+json`, avec l'opération `test` sur `/rev` qui fait échouer l'envoi si l'élément a changé ;
 * `POST …/workitems/${type}` ; portée « vso.work_write ». La page ne dit pas le code rendu quand `test` échoue : tout refus est
 * suivi d'une relecture. La version d'API est celle de la lecture de la connexion (7.0 si aucune n'est saisie), non essayée ici.
 */
import { asList, at, changeOf, isRecord, labelsOf, textOf, type AdapterContext, type ColumnChange, type ToolRequest, type ToolStatus, type WritebackAdapter } from './types';

const PATHS: Readonly<Record<string, string>> = { Titre: 'System.Title', Statut: 'System.State', 'Étiquettes': 'System.Tags' };
const wit = (ctx: AdapterContext) => [ctx.params.project ?? '', '_apis', 'wit'];
const version = (ctx: AdapterContext) => ({ 'api-version': ctx.filters['api-version'] || '7.0' });
const patch = (ctx: AdapterContext, method: 'PATCH' | 'POST', last: string, body: unknown): ToolRequest => ({ method, path: [...wit(ctx), 'workitems', last], query: version(ctx), body, contentType: 'application/json-patch+json' });
const ops = (changes: readonly ColumnChange[]) =>
  changes.filter((c) => PATHS[c.column]).map((c) => ({ op: 'add', path: `/fields/${PATHS[c.column]}`, value: c.kind === 'labels' ? labelsOf(c.text).join('; ') : c.text }));

export const azureDevopsWriteback: WritebackAdapter = {
  tool: 'Azure DevOps',
  descriptors: ['azure-devops-server-work-items'],
  id: /^[0-9]{1,20}$/,
  columns: [
    { column: 'Titre', kind: 'text' },
    { column: 'Statut', kind: 'status' },
    { column: 'Étiquettes', kind: 'labels' },
  ],
  notOffered: { Responsable: 'Azure DevOps demande un compte précis ; le nom affiché ne suffit pas pour le reconnaître.' },
  rights: 'Jeton d’accès personnel avec la portée « Éléments de travail (lecture et écriture) ».',
  guard: 'Azure DevOps refuse l’envoi si l’élément a changé depuis sa relecture (numéro de révision).',
  read: (ctx, id) => ({ method: 'GET', path: [...wit(ctx), 'workitems', id], query: version(ctx) }),
  record: (body) => body,
  revision: (raw) => textOf(at(raw, 'rev')) || null,
  optionRequests: (ctx) => [{ method: 'GET', path: [...wit(ctx), 'workitemtypes'], query: version(ctx) }],
  parseOptions: ([body]) => {
    const types = asList(at(body, 'value')).filter((t) => t.isDisabled !== true && textOf(t.name));
    const statuses = new Map<string, ToolStatus>();
    // Les états d'un type sont les clés de ses passages (`transitions`) ; la clé vide est le point de départ.
    for (const t of types) for (const name of isRecord(t.transitions) ? Object.keys(t.transitions) : []) if (name) statuses.set(name, { value: name, label: name, ref: name });
    return { statuses: [...statuses.values()], create: [{ key: 'type', label: 'Type des éléments créés', options: types.map((t) => ({ value: textOf(t.name), label: textOf(t.name) })) }], cut: false };
  },
  update: (ctx, id, raw, changes) => {
    const rev = at(raw, 'rev');
    if (typeof rev !== 'number') return { steps: [], refused: changes.map((c) => ({ column: c.column, reason: 'Azure DevOps n’a pas rendu le numéro de révision de cet élément : rien n’est envoyé.' })) };
    return { steps: [{ request: patch(ctx, 'PATCH', id, [{ op: 'test', path: '/rev', value: rev }, ...ops(changes)]), columns: changes.map((c) => c.column) }], refused: [] };
  },
  create: (ctx, changes, choices) => {
    // Le statut de départ est fixé par le type : il est changé ensuite, par une modification.
    const first = changes.filter((c) => c !== changeOf(changes, 'Statut'));
    return { request: patch(ctx, 'POST', `$${choices.type ?? ''}`, ops(first)), columns: first.map((c) => c.column) };
  },
};
