/**
 * Renvoi vers OpenProject (D-589). Lu le 2026-12-24 dans le code et la documentation publiés (opf/openproject, branche dev,
 * `docs/api/apiv3/paths/work_package.yml`, `work_packages.yml`) : `PATCH /api/v3/work_packages/{id}` avec `lockVersion`
 * obligatoire (`subject`, `startDate`, `dueDate`, `_links.status.href`) → 200 ; 409 si la version est périmée ; 422 si le statut
 * n'est pas permis. `POST /api/v3/work_packages` avec `_links.project` et `_links.type`. Listes : `/statuses`, `/types`, `/projects`.
 */
import { asList, at, fieldsOf, single, textOf, type ColumnChange, type WritebackAdapter } from './types';

const API = ['api', 'v3'];
const href = (kind: string, id: string) => ({ href: `/api/v3/${kind}/${id}` });
/** `_links` est réuni à part : statut, projet et type y vont ensemble. */
const FIELDS = {
  Titre: (c: ColumnChange) => ({ subject: c.text }),
  'Début': (c: ColumnChange) => ({ startDate: c.text || null }),
  'Échéance': (c: ColumnChange) => ({ dueDate: c.text || null }),
};
const elements = (body: unknown) => asList(at(at(body, '_embedded'), 'elements'));
const options = (body: unknown) => elements(body).filter((e) => textOf(e.id)).map((e) => ({ value: textOf(e.id), label: textOf(e.name) || textOf(e.id) }));

export const openprojectWriteback: WritebackAdapter = {
  tool: 'OpenProject',
  descriptors: ['openproject-work-packages'],
  id: /^[0-9]{1,20}$/,
  columns: [
    { column: 'Titre', kind: 'text' },
    { column: 'Statut', kind: 'status' },
    { column: 'Début', kind: 'date' },
    { column: 'Échéance', kind: 'date' },
  ],
  notOffered: { Responsable: 'OpenProject demande un compte précis ; le nom affiché ne suffit pas pour le reconnaître.' },
  rights: 'Droits du compte dans le projet OpenProject : modifier les lots de travaux et leur statut ; en ajouter pour en créer.',
  guard: 'OpenProject refuse l’envoi si le lot a changé depuis sa relecture (numéro de version).',
  read: (_ctx, id) => ({ method: 'GET', path: [...API, 'work_packages', id] }),
  record: (body) => body,
  revision: (raw) => textOf(at(raw, 'lockVersion')) || null,
  optionRequests: () => [
    { method: 'GET', path: [...API, 'statuses'] },
    { method: 'GET', path: [...API, 'projects'], query: { pageSize: '100' } },
    { method: 'GET', path: [...API, 'types'] },
  ],
  parseOptions: ([statuses, projects, types]) => ({
    statuses: elements(statuses).filter((s) => textOf(s.id) && textOf(s.name)).map((s) => ({ value: textOf(s.name), label: textOf(s.name), ref: textOf(s.id) })),
    create: [
      { key: 'project', label: 'Projet des lots créés', options: options(projects) },
      { key: 'type', label: 'Type des lots créés', options: options(types) },
    ],
    cut: Number(at(projects, 'total') ?? 0) > elements(projects).length,
  }),
  update: (_ctx, id, raw, changes) => {
    const lock = at(raw, 'lockVersion');
    if (typeof lock !== 'number') return { steps: [], refused: changes.map((c) => ({ column: c.column, reason: 'OpenProject n’a pas rendu le numéro de version de ce lot : rien n’est envoyé.' })) };
    const { fields, columns } = fieldsOf(changes, { ...FIELDS, Statut: (c) => ({ _links: { status: href('statuses', c.ref ?? '') } }) });
    return single({ method: 'PATCH', path: [...API, 'work_packages', id], body: { lockVersion: lock, ...fields } }, columns);
  },
  create: (_ctx, changes, choices) => {
    const { fields, columns } = fieldsOf(changes, FIELDS);
    return { request: { method: 'POST', path: [...API, 'work_packages'], body: { ...fields, _links: { project: href('projects', choices.project ?? ''), type: href('types', choices.type ?? '') } } }, columns };
  },
};
