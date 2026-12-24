/**
 * Renvoi vers GitLab (D-589). Lu le 2026-12-24 : https://docs.gitlab.com/api/issues/ —
 * `GET` et `PUT /projects/:id/issues/:issue_iid` (`title`, `due_date`, `start_date` depuis 19.1, `state_event` « close » ou
 * « reopen », `add_labels`, `remove_labels`, `lock_version` depuis 19.7 : 409 si le titre ou la description a changé) ;
 * `POST /projects/:id/issues` (`title` exigé). La page ne nomme pas la portée du jeton : « api » est à confirmer sur l'instance.
 */
import { at, fieldsOf, labelsOf, single, textOf, type AdapterContext, type ColumnChange, type WritebackAdapter } from './types';

const issues = (ctx: AdapterContext) => ['api', 'v4', 'projects', ctx.params.project ?? '', 'issues'];

export const gitlabWriteback: WritebackAdapter = {
  tool: 'GitLab',
  descriptors: ['gitlab-project-issues'],
  id: /^[0-9]{1,20}$/,
  columns: [
    { column: 'Titre', kind: 'text' },
    { column: 'Statut', kind: 'status' },
    { column: 'Début', kind: 'date' },
    { column: 'Échéance', kind: 'date' },
    { column: 'Étiquettes', kind: 'labels' },
  ],
  notOffered: { Responsable: 'GitLab demande le numéro d’un compte ; le nom affiché ne suffit pas pour le reconnaître.' },
  rights: 'Jeton avec la portée « api » (« read_api » ne permet que la lecture), et un rôle qui peut modifier les tickets du projet.',
  guard: 'Le ticket est relu juste avant l’envoi ; GitLab 19.7 ou plus récent contrôle aussi son numéro de version.',
  read: (ctx, id) => ({ method: 'GET', path: [...issues(ctx), id] }),
  record: (body) => body,
  revision: (raw) => textOf(at(raw, 'lock_version')) || null,
  optionRequests: () => [],
  parseOptions: () => ({ statuses: [{ value: 'opened', label: 'Ouvert', ref: 'reopen' }, { value: 'closed', label: 'Fermé', ref: 'close' }], create: [], cut: false }),
  update: (ctx, id, raw, changes) => {
    const { fields, columns } = fieldsOf(changes, {
      Titre: (c) => ({ title: c.text }),
      Statut: (c) => ({ state_event: c.text === 'closed' ? 'close' : 'reopen' }),
      'Début': (c) => ({ start_date: c.text }),
      'Échéance': (c) => ({ due_date: c.text }),
      'Étiquettes': (c) => {
        const now = labelsOf(c.before);
        const want = labelsOf(c.text);
        const add = want.filter((l) => !now.includes(l));
        const remove = now.filter((l) => !want.includes(l));
        return { ...(add.length ? { add_labels: add.join(',') } : {}), ...(remove.length ? { remove_labels: remove.join(',') } : {}) };
      },
    });
    const lock = at(raw, 'lock_version');
    return single({ method: 'PUT', path: [...issues(ctx), id], body: { ...fields, ...(typeof lock === 'number' ? { lock_version: lock } : {}) } }, columns);
  },
  create: (ctx, changes) => {
    const { fields, columns } = fieldsOf(changes, {
      Titre: (c) => ({ title: c.text }),
      'Début': (c: ColumnChange) => (c.text ? { start_date: c.text } : {}),
      'Échéance': (c: ColumnChange) => (c.text ? { due_date: c.text } : {}),
      'Étiquettes': (c: ColumnChange) => ({ labels: labelsOf(c.text).join(',') }),
    });
    return { request: { method: 'POST', path: issues(ctx), body: fields }, columns };
  },
};
