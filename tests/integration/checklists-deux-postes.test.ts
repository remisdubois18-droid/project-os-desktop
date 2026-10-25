/**
 * Liste à cocher libre sur deux postes et un point réels, en processus (P3b ; forme de `partage-projet-deux-postes`).
 * Preuves : les cases ajoutées, cochées, renommées, déplacées et retirées sur deux postes, y compris des écritures
 * concurrentes avant synchronisation, sont acceptées au point et rejouées sans « Rejeu divergent » ni opération reçue en
 * échec ; la table `checklist_items` est identique sur les trois postes ; une action supprimée puis restaurée garde sa liste.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

/** Application réelle dont on garde les contextes de modules (rejeu d'une opération reçue, comme le fait `sync`). */
function app(name: string): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
  const x = env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules,
  });
  return { x, contexts };
}



const ROWS = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; item_id: string; project_id: string; position: number; text: string; done: number; done_by: string | null }>(
    `SELECT id, item_id, project_id, position, text, done, done_by FROM checklist_items ORDER BY item_id, position, id`,
  );
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const { x: p } = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
  const n = app('N');
  await n.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n: n.x, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(run.realigned ?? false).toBe(false);
  expect(failedHere(x)).toEqual([]);
  return run;
};

describe('P3b : liste à cocher sur deux postes et un point', () => {
  it('cases ajoutées en concurrence, cochées, renommées, déplacées, retirées : rejouées partout, table identique, sans rejeu divergent', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    const action = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Livrer la version' });
    await w.a.call('checklist.add', { itemId: action.id, text: 'Rédiger les notes' });
    await w.a.call('checklist.add', { itemId: action.id, text: 'Tester' });
    await sync(w.a);
    await sync(w.n);
    expect(ROWS(w.n)).toEqual(ROWS(w.a));
    expect(ROWS(w.a)).toHaveLength(2);

    // Nina coche, renomme et ajoute pendant qu'Camille (A) ajoute, sans synchroniser entre les deux.
    const [first, second] = (await w.n.call('checklist.list', { itemId: action.id })).entries;
    await w.n.call('checklist.toggle', { id: first!.id, done: true });
    await w.n.call('checklist.rename', { id: second!.id, text: 'Tester sur deux postes' });
    await w.n.call('checklist.add', { itemId: action.id, text: 'Ajoutée par Nina' });
    await w.a.call('checklist.add', { itemId: action.id, text: 'Ajoutée par Camille' });

    await sync(w.n);
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
    const atPoint = ROWS(w.p);
    expect(atPoint).toHaveLength(4);
    expect(atPoint.find((r) => r.id === first!.id)).toMatchObject({ done: 1, done_by: 'Nina' });
    expect(atPoint.map((r) => r.text)).toContain('Tester sur deux postes');
        expect(ROWS(w.a)).toEqual(atPoint);
    expect(ROWS(w.n)).toEqual(atPoint);

    // Déplacement (rejoué partout), puis retrait.
    await w.a.call('checklist.move', { id: second!.id, direction: 'up' });
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
    expect(ROWS(w.n)).toEqual(ROWS(w.a));
    expect((await w.n.call('checklist.list', { itemId: action.id })).entries.map((e) => e.text)[0]).toBe('Tester sur deux postes');

    // Retrait puis suppression/restauration de l'action : la liste suit partout.
    await w.a.call('checklist.remove', { id: second!.id });
    const current = await w.a.call('items.get', { id: action.id });
    const deleted = await w.a.call('items.delete', { id: action.id, rev: current.rev });
    await w.a.call('items.restore', { id: action.id, rev: deleted.rev });
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
    const finalRows = ROWS(w.p);
    expect(finalRows).toHaveLength(3);
    expect(ROWS(w.a)).toEqual(finalRows);
    expect(ROWS(w.n)).toEqual(finalRows);
    expect(failedHere(w.p)).toEqual([]);
    expect((await w.n.call('checklist.list', { itemId: action.id })).total).toBe(3);
  }, 240_000);
});
