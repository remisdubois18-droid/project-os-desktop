/**
 * Montage d'essai des sondages en équipe : deux postes et un point réels, en processus (forme de
 * `tests/integration/checklists-deux-postes.test.ts`). Fichier sans essai.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { expect } from 'vitest';
import type { BackendApp } from '../../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../../src/backend/sync-server/authority';
import { createSyncServer } from '../../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

export interface World {
  env: TestEnv;
  /** Poste A (Camille, administratrice) : poste de l'urne dans les essais. */
  a: BackendApp;
  /** Point de synchronisation. */
  p: BackendApp;
  /** Poste B (Nina). */
  n: BackendApp;
  nina: { id: string; name: string };
  camille: { id: string; name: string };
  /** Contextes des modules du poste B (rejeu d'une opération, comme le fait `sync`). */
  contextsN: Map<string, ModuleContext>;
  close(): Promise<void>;
}

/** Application réelle dont on garde les contextes de modules. */
function app(env: TestEnv, name: string): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
  const x = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules });
  return { x, contexts };
}

export async function world(): Promise<World> {
  const env = testEnv();
  const root = env.root;
  const { x: a } = app(env, 'A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const { x: p } = app(env, 'Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  const server: Server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
  const n = app(env, 'N');
  await n.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return {
    env,
    a,
    p,
    n: n.x,
    nina,
    camille,
    contextsN: n.contexts,
    async close() {
      server.closeAllConnections?.();
      await new Promise<void>((r) => server.close(() => r()));
      authority.close();
      env.cleanup();
    },
  };
}

const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

/** Synchronise un poste : tout est accepté, rien n'est reçu en échec, aucun réalignement. */
export async function sync(x: BackendApp): Promise<void> {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(run.realigned ?? false).toBe(false);
  expect(failedHere(x)).toEqual([]);
}

/** Contenu de toutes les tables d'un espace, lignes triées (indépendant de l'ordre physique), hors `except`. */
export function dump(x: BackendApp, except: readonly string[] = []): Record<string, string[]> {
  const db = x.requireSession().db;
  const out: Record<string, string[]> = {};
  for (const { name } of db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")) {
    if (except.includes(name)) continue;
    out[name] = db.all<unknown>(`SELECT * FROM "${name}"`).map((r) => JSON.stringify(r)).sort();
  }
  return out;
}

/** Tables d'un espace dont au moins une ligne contient `needle` (ligne lue en JSON). */
export function tablesWith(x: BackendApp, needle: string): string[] {
  return Object.entries(dump(x))
    .filter(([, rows]) => rows.some((r) => r.includes(needle)))
    .map(([table]) => table);
}

/** Lignes d'une table qui contiennent `needle`. */
export function rowsWith(x: BackendApp, table: string, needle: string): string[] {
  return (dump(x)[table] ?? []).filter((r) => r.includes(needle));
}
