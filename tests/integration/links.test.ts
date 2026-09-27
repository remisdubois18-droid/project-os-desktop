/** Liens entre objets : dépendances entre projets (UC-21), cycles refusés, liens entrants. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let p1: string;
let p2: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  p1 = (await app.call('projects.create', { name: 'Infrastructure', methodKey: 'builtin.simple' })).id;
  p2 = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

describe('dépendances entre projets (UC-21)', () => {
  it('crée une dépendance vers un autre projet, visible comme lien entrant, et trace la cible', async () => {
    const serveurs = await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Installer les serveurs' });
    const bascule = await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'Basculer la messagerie' });
    const link = await app.call('links.create', { projectId: p2, fromId: bascule.id, toId: serveurs.id, kind: 'depends_on' });
    expect(link).toMatchObject({ projectId: p2, fromId: bascule.id, toId: serveurs.id, kind: 'depends_on' });

    // Le lien appartient au projet source ; le projet cible le voit seulement en demandant les liens entrants.
    expect(await app.call('links.list', { projectId: p2 })).toHaveLength(1);
    expect(await app.call('links.list', { projectId: p1 })).toHaveLength(0);
    expect((await app.call('links.list', { projectId: p1, includeIncoming: true })).map((l) => l.id)).toEqual([link.id]);
    expect((await app.call('links.list', { projectId: p1, itemId: serveurs.id, includeIncoming: true })).map((l) => l.id)).toEqual([link.id]);

    const created = (await app.call('history.list', { projectId: p2 })).find((e) => e.entityKind === 'link');
    expect(created?.data).toMatchObject({ kind: 'depends_on', toProjectId: p1 });

    // Suppression : même trace de la cible que la création (demande F-9), aucun événement dans le projet amont.
    await app.call('links.delete', { id: link.id });
    const deleted = (await app.call('history.list', { projectId: p2 })).find((e) => e.entityKind === 'link' && e.action === 'deleted');
    expect(deleted?.data).toEqual({ fromId: bascule.id, toId: serveurs.id, kind: 'depends_on', toProjectId: p1 });
    expect((await app.call('history.list', { projectId: p1 })).filter((e) => e.entityKind === 'link')).toEqual([]);
  });

  it('suppression d’un lien interne au projet : pas de projet cible dans la trace', async () => {
    const a = await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'B' });
    const link = await app.call('links.create', { projectId: p1, fromId: a.id, toId: b.id, kind: 'depends_on' });
    await app.call('links.delete', { id: link.id });
    const deleted = (await app.call('history.list', { projectId: p1 })).find((e) => e.entityKind === 'link' && e.action === 'deleted');
    expect(deleted?.data).toEqual({ fromId: a.id, toId: b.id, kind: 'depends_on' });
  });

  it('refuse les autres genres de lien entre projets et un élément source d’un autre projet', async () => {
    const a = await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'B' });
    await expect(app.call('links.create', { projectId: p2, fromId: b.id, toId: a.id, kind: 'relates' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('links.create', { projectId: p1, fromId: b.id, toId: a.id, kind: 'depends_on' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'L’élément source doit appartenir au projet du lien.',
    });
  });

  it('refuse une dépendance circulaire, directe ou indirecte, y compris entre projets', async () => {
    const a = await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'B' });
    const c = await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'C' });
    await app.call('links.create', { projectId: p2, fromId: b.id, toId: a.id, kind: 'depends_on' }); // B dépend de A
    await app.call('links.create', { projectId: p2, fromId: c.id, toId: b.id, kind: 'depends_on' }); // C dépend de B
    await expect(app.call('links.create', { projectId: p1, fromId: a.id, toId: c.id, kind: 'depends_on' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('Dépendance circulaire'),
    });
    await expect(app.call('links.create', { projectId: p1, fromId: a.id, toId: a.id, kind: 'depends_on' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('un projet clôturé ne peut plus créer de dépendance, mais reste une cible possible', async () => {
    const a = await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'B' });
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'annulee' });
    const project = await app.call('projects.get', { id: p1 });
    await app.call('projects.close', { id: p1, rev: project.project.rev, kind: 'approved', comment: 'Bilan' });
    await expect(app.call('links.create', { projectId: p1, fromId: a.id, toId: b.id, kind: 'depends_on' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('links.create', { projectId: p2, fromId: b.id, toId: a.id, kind: 'depends_on' })).resolves.toMatchObject({ kind: 'depends_on' });
  });
});
