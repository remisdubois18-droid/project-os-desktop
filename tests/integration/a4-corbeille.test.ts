/**
 * A4 — corbeille (UC-37, UC-16, UC-15, UC-42) : ce que lira l'écran « Éléments supprimés » (`items.list` avec
 * `includeDeleted`) et ce que fait la restauration (`items.restore`), sur l'API réelle.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const today = toIsoDate(new Date());

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet test', code: 'PT', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

describe('suppression puis restauration d’un élément', () => {
  it('l’élément supprimé se lit avec includeDeleted ; restauré, il garde identifiant, référence, état et valeurs', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger', fields: { echeance: '2026-11-02', responsable: 'Alex' } });
    const b = await app.call('items.create', { projectId, typeKey: 'action', title: 'Autre' });
    const t = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_cours' });
    const del = await app.call('items.delete', { id: a.id, rev: t.rev });
    expect(del.deletedAt).not.toBeNull();

    const shown = (await app.call('items.list', { projectId, includeDeleted: true })).filter((i) => i.deletedAt);
    expect(shown.map((i) => i.id)).toEqual([a.id]);
    expect(shown[0]).toMatchObject({ updatedBy: 'Testeur' });
    expect((await app.call('items.list', { projectId })).map((i) => i.id)).toEqual([b.id]);

    const back = await app.call('items.restore', { id: a.id, rev: del.rev });
    expect(back).toMatchObject({ id: a.id, ref: a.ref, state: 'en_cours', title: 'Rédiger', deletedAt: null });
    expect(back.fields).toEqual(t.fields);
    expect((await app.call('items.list', { projectId })).map((i) => i.ref).sort()).toEqual(['A-1', 'A-2']);
    const hist = await app.call('history.list', { entityId: a.id });
    expect(hist.map((h) => h.action).reverse()).toEqual(['created', 'transitioned', 'deleted', 'restored']);
  });

  it('cases à cocher et dépendance d’un élément supprimé puis restauré sont toujours là', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Avec cases' });
    const b = await app.call('items.create', { projectId, typeKey: 'action', title: 'Dépendance' });
    await app.call('checklist.add', { itemId: a.id, text: 'Première case' });
    const list = await app.call('checklist.add', { itemId: a.id, text: 'Seconde case' });
    await app.call('checklist.toggle', { id: list.entries[0]!.id, done: true });
    await app.call('links.create', { projectId, fromId: a.id, toId: b.id, kind: 'depends_on' });

    const del = await app.call('items.delete', { id: a.id, rev: a.rev });
    await app.call('items.restore', { id: a.id, rev: del.rev });

    const after = await app.call('checklist.list', { itemId: a.id });
    expect(after.entries.map((e) => [e.text, e.done])).toEqual([
      ['Première case', true],
      ['Seconde case', false],
    ]);
    const links = await app.call('links.list', { projectId, itemId: a.id, kind: 'depends_on', includeIncoming: true });
    expect(links.map((l) => [l.fromId, l.toId])).toEqual([[a.id, b.id]]);
  });

  it('un élément en retard n’est pas compté par le tableau de bord quand il est supprimé, et l’est de nouveau restauré', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'En retard', fields: { echeance: addDays(today, -3) } });
    const def = async () => {
      const detail = await app.call('projects.get', { id: projectId });
      return detail.method.definition;
    };
    const overdue = async () => computeCockpit(await def(), await app.call('items.list', { projectId, includeDeleted: true }), today).overdue.length;
    expect(await overdue()).toBe(1);
    const del = await app.call('items.delete', { id: a.id, rev: a.rev });
    expect(await overdue()).toBe(0);
    await app.call('items.restore', { id: a.id, rev: del.rev });
    expect(await overdue()).toBe(1);
  });

  it('refuse la restauration dans un projet clôturé, avec un message clair et sans rien écrire', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'À restaurer' });
    const del = await app.call('items.delete', { id: a.id, rev: a.rev });
    const project = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: project.project.rev, kind: 'approved', comment: 'Terminé' });
    const before = (await app.call('history.list', { entityId: a.id })).length;
    await expect(app.call('items.restore', { id: a.id, rev: del.rev })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringContaining('clôturé ou archivé'),
    });
    expect((await app.call('items.get', { id: a.id })).deletedAt).not.toBeNull();
    expect((await app.call('history.list', { entityId: a.id })).length).toBe(before);
  });

  it('seconde restauration avec l’ancienne révision : CONFLICT, aucun écrasement', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Deux postes' });
    const del = await app.call('items.delete', { id: a.id, rev: a.rev });
    const back = await app.call('items.restore', { id: a.id, rev: del.rev });
    await expect(app.call('items.restore', { id: a.id, rev: del.rev })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('items.get', { id: a.id })).rev).toBe(back.rev);
  });
});

describe('équipe : droit de restaurer', () => {
  it('un compte sans le droit est refusé, et access.myPermissions le dit (ce que lit l’écran)', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Protégé' });
    const del = await app.call('items.delete', { id: a.id, rev: a.rev });
    const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lecteur = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', {
      name: 'Lecture seule',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'workspace' } },
      ],
    });
    await app.call('access.assign', { accountId: lecteur.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: lecteur.id });

    const mine = await app.call('access.myPermissions', { projectId });
    expect(mine.capabilities.find((c) => c.method === 'items.list')?.decision).toMatch(/always|granted/);
    expect(mine.capabilities.find((c) => c.method === 'items.restore')?.decision).not.toMatch(/always|granted/);
    expect((await app.call('items.list', { projectId, includeDeleted: true })).some((i) => i.deletedAt)).toBe(true);
    await expect(app.call('items.restore', { id: a.id, rev: del.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('items.restore', { id: a.id, rev: del.rev })).deletedAt).toBeNull();
  });
});
