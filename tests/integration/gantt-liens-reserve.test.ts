/**
 * GANTT-LIENS, relance 2 (mineurs) — rejeu direct (port de rejeu du module `sync`, modèle de `meetings-merge`) sur un seul poste :
 * - un lien entre projets remplacé par la règle du plus petit identifiant garde son extrémité de remplacement (`link_ends` reposée sur le lien gardé) ;
 * - le lien remplacé laisse un événement « retiré » qui dit le remplacement ; reposé (« en réserve ») quand le lien gardé est retiré par une opération
 *   d'avant sa pose, avec son extrémité ;
 * - une pose d'avant un retrait déjà connu n'écrit aucune ligne ; le retrait rejoué d'un lien jamais reçu n'écrit rien.
 * Les deux projets sont détenus (le rejeu de `links.create` lit l'objet cible ; sans lui, le lien arrive par un document `link-end`, zone SD).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const contexts = new Map<string, ModuleContext>();
function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
}

const SMALL = '00000000-0000-7000-8000-000000000001';
const SMALLER = '00000000-0000-7000-8000-000000000000';

async function setup() {
  env = testEnv();
  contexts.clear();
  const app: BackendApp = env.makeApp({ settingsDir: join(env.root, 'reglages'), defaultWorkspacesDir: env.workspacesDir, defaultUserName: 'Profil', modules: withContexts() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id as string;
  const beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id as string;
  const aval = (await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Aval' })).id as string;
  const amont = (await app.call('items.create', { projectId: beta, typeKey: 'action', title: 'Amont' })).id as string;
  const link = await app.call('links.create', { projectId: alpha, fromId: aval, toId: amont, kind: 'depends_on' });
  const db = app.requireSession().db;
  db.run(
    `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
     VALUES (?, ?, ?, 'B-1', 'Amont', 'À faire', 'todo', 0, '2026-10-08T12:00:00Z')`,
    link.id,
    amont,
    beta,
  );
  let n = 0;
  const replay = (method: string, params: unknown, createdIds: string[], at: string) =>
    contexts.get('sync')!.capture.replay({ id: `op-relance2-${++n}`, method, params, createdIds, accountId: camille.id, accountName: camille.name, at, source: 'received' });
  const links = () => db.all<{ id: string }>('SELECT id FROM links ORDER BY id').map((r) => r.id);
  const ends = () => db.all<{ link_id: string; item_id: string; ref: string }>('SELECT link_id, item_id, ref FROM link_ends ORDER BY link_id');
  const events = (id: string) => db.all<{ action: string; data: string }>(`SELECT action, data FROM events WHERE entity_kind = 'link' AND entity_id = ? ORDER BY seq`, id).map((e) => ({ action: e.action, data: JSON.parse(e.data) }));
  return { app, alpha, beta, aval, amont, link, replay, links, ends, events };
}

describe('lien remplacé par la règle du rejeu (relance 2)', () => {
  it('lien entre projets remplacé : link_ends reposée sur le lien gardé ; événement « retiré » du remplacement ; reposé avec son extrémité', async () => {
    const w = await setup();
    const create = { projectId: w.alpha, fromId: w.aval, toId: w.amont, kind: 'depends_on' };
    // Pose rejouée d'un autre poste, plus petit identifiant, heure d'avant : elle remplace le lien d'ici.
    expect(await w.replay('links.create', create, [SMALL], '2020-01-01T00:00:00.000Z')).toMatchObject({ ok: true });
    expect(w.links()).toEqual([SMALL]);
    expect(w.ends()).toEqual([{ link_id: SMALL, item_id: w.amont, ref: 'B-1' }]);
    expect(w.events(w.link.id).at(-1)).toEqual({
      action: 'deleted',
      data: expect.objectContaining({ fromId: w.aval, toId: w.amont, kind: 'depends_on', toProjectId: w.beta, superseded: true, replacedBy: SMALL }),
    });
    // Le lien gardé est retiré par une opération d'avant la pose du lien d'ici : celui-ci revient, avec son extrémité.
    expect(await w.replay('links.delete', { id: SMALL }, [], '2020-01-02T00:00:00.000Z')).toMatchObject({ ok: true });
    expect(w.links()).toEqual([w.link.id]);
    expect(w.ends()).toEqual([{ link_id: w.link.id, item_id: w.amont, ref: 'B-1' }]);
    expect(w.events(w.link.id).at(-1)).toEqual({ action: 'created', data: expect.objectContaining({ restored: true, toProjectId: w.beta }) });
    // Une pose rejouée d'avant ce retrait n'écrit aucune ligne ; le retrait rejoué d'un lien jamais reçu n'écrit rien.
    expect(await w.replay('links.create', create, [SMALLER], '2020-01-01T12:00:00.000Z')).toMatchObject({ ok: true });
    expect(w.links()).toEqual([w.link.id]);
    expect(await w.replay('links.delete', { id: '00000000-0000-7000-8000-0000000000ff' }, [], '2030-01-01T00:00:00.000Z')).toMatchObject({ ok: true });
    expect(w.links()).toEqual([w.link.id]);
  });

  it('retrait d’un lien en réserve (appel local) : vaut pour la paire, la ligne posée avant lui est retirée', async () => {
    const w = await setup();
    const create = { projectId: w.alpha, fromId: w.aval, toId: w.amont, kind: 'depends_on' };
    expect(await w.replay('links.create', create, [SMALL], '2020-01-01T00:00:00.000Z')).toMatchObject({ ok: true });
    await w.app.call('links.delete', { id: w.link.id });
    expect(w.links()).toEqual([]);
    expect(w.ends()).toEqual([]);
    expect(await w.app.call('links.list', { projectId: w.alpha })).toEqual([]);
  });
});
