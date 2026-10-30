/**
 * TL1, suite de sécurité (5) : versions mixtes (R-ANCIEN, Demandes 10 et 15 de la fiche). Le poste N est une application
 * ANCIENNE : son code ne connaît pas la « Tableau libre » 1.2.0 (le graphe de modules de N est chargé avec une liste de
 * méthodes fournies sans elle) ; son cache des définitions est donc froid et `installBuiltins` ne l'ajoute pas. Postes A
 * et point : code courant. Même harnais que `tl1-deux-postes.test.ts`. Postes simulés dans un seul processus : jamais deux
 * PC. Le test CONSTATE (rien n'est corrigé dans le noyau) et prouve ce qui doit rester vrai : aucun lecteur d'espace ne
 * tombe pour les AUTRES projets.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
const oldApps: BackendApp[] = [];
afterEach(async () => {
  for (const x of oldApps.splice(0)) x.dispose();
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
  vi.doUnmock('../../src/core/methods/builtin/index');
  vi.resetModules();
});

const current = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });

/** Application dont le code ne contient pas la 1.2.0 : modules rechargés avec une liste de méthodes fournies sans elle. */
async function oldApp(name: string): Promise<BackendApp> {
  vi.resetModules();
  vi.doMock('../../src/core/methods/builtin/index', async (importOriginal) => {
    const original = await importOriginal<typeof import('../../src/core/methods/builtin/index')>();
    return { ...original, BUILTIN_METHODS: original.BUILTIN_METHODS.filter((m) => !(m.key === 'builtin.board' && m.version === '1.2.0')) };
  });
  const { BackendApp: OldBackendApp } = await import('../../src/backend/app/backend-app');
  const { BACKEND_MODULES: oldModules } = await import('../../src/backend/modules/registry');
  const x = new OldBackendApp({
    settingsDir: join(env.root, `reglages-${name}`),
    appName: 'Project OS',
    appVersion: '0.0.0-ancien',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    codeRequirement: 'off',
    secrets: new MemorySecretStore(),
    modules: oldModules,
  });
  oldApps.push(x);
  return x;
}

async function world(removeRow = false) {
  env = testEnv();
  const root = env.root;
  const a = current('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = current('Point');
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
  const n = await oldApp('N-ancien');
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  if (removeRow) {
    // Poste qui n'a jamais reçu la ligne de la 1.2.0 : levée des déclencheurs d'immuabilité dans cette base d'essai seulement.
    const dbN = n.requireSession().db;
    for (const t of dbN.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'method_versions'`)) dbN.run(`DROP TRIGGER "${t.name}"`);
    dbN.run(`DELETE FROM method_versions WHERE method_key = 'builtin.board' AND version = '1.2.0'`);
  }
  return { a, p, n, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
};
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  for (const x of [w.n, w.a, w.n, w.a]) await sync(x);
};
const probe = (f: () => Promise<unknown>) => f().then(() => 'ok', (e: Error) => `refus : ${e.message.slice(0, 120)}`);

/** Tout ce qu'un lecteur d'espace lit sur N : chaque projet listé est ouvert et ses éléments lus (aucun lecteur ne doit tomber). */
async function readAll(x: BackendApp) {
  const out: Record<string, { version: string; titles: string[] }> = {};
  for (const sum of await x.call('projects.list')) {
    const d = await x.call('projects.get', { id: sum.id });
    const items = await x.call('items.list', { projectId: sum.id });
    out[sum.name] = { version: d.project.methodVersion, titles: items.map((i) => i.title).sort() };
  }
  return out;
}

const seed = async (w: Awaited<ReturnType<typeof world>>) => {
  const autre = await w.a.call('projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' });
  await w.a.call('access.shareProject', { projectId: autre.id, accountId: w.nina.id, level: 'write' });
  await w.a.call('items.create', { projectId: autre.id, typeKey: 'action', title: 'Action ordinaire', fields: { echeance: '2026-11-05' } });
  const tab = await w.a.call('projects.create', { name: 'Tableau récent', methodKey: 'builtin.board' });
  await w.a.call('access.shareProject', { projectId: tab.id, accountId: w.nina.id, level: 'write' });
  await w.a.call('items.create', { projectId: tab.id, typeKey: 'carte', title: 'Carte datée', fields: { responsable: 'Camille', echeance: '2026-11-20' } });
  await w.a.call('items.create', { projectId: tab.id, typeKey: 'carte', title: 'Carte simple', fields: { description: 'Texte' } });
  await settle(w);
  return { autre, tab };
};

describe('poste ancien (code sans la 1.2.0), cache des définitions froid', () => {
  it('(i) la ligne de la 1.2.0 est arrivée avec l’espace : tableau en 1.2.0, cartes datées identiques, aucune opération refusée, tous les lecteurs fonctionnent', async () => {
    const w = await world(false);
    expect(w.n.requireSession().db.all(`SELECT 1 FROM method_versions WHERE method_key = 'builtin.board' AND version = '1.2.0'`)).toHaveLength(1);
    await seed(w);
    const onN = await readAll(w.n);
    expect(onN['Tableau récent']).toEqual({ version: '1.2.0', titles: ['Carte datée', 'Carte simple'] });
    expect(onN['Autre projet']!.titles).toEqual(['Action ordinaire']);
    expect(onN).toEqual(await readAll(w.a));
    for (const x of [w.a, w.n]) expect(x.requireSession().db.all(`SELECT method FROM sync_received WHERE outcome = 'failed'`)).toEqual([]);
    expect(w.n.requireSession().db.all(`SELECT method FROM sync_ops WHERE state = 'refused'`)).toEqual([]);
  }, 300_000);

  it('(ii) CONSTAT, Demande 18 : sans la ligne de la 1.2.0, le tableau est créé en 1.0.0 chez N (version non portée par l’opération) et ses cartes datées échouent ; les autres projets et tous les lecteurs de N fonctionnent', async () => {
    const w = await world(true);
    const { autre, tab } = await seed(w);
    // L'opération rejouée ne porte pas de version (la ligne exacte : `projects.ts:265`, `params.methodVersion ?? latestPublished`).
    const op = w.a.requireSession().db.get<{ params: string }>(`SELECT params FROM sync_ops WHERE method = 'projects.create' AND params LIKE '%Tableau récent%'`)!;
    expect(JSON.parse(op.params)).toEqual({ name: 'Tableau récent', methodKey: 'builtin.board' });
    // A : inchangé.
    expect((await w.a.call('projects.get', { id: tab.id })).project.methodVersion).toBe('1.2.0');
    // N : le projet NE disparaît PAS de la liste et AUCUN lecteur ne tombe, pour le tableau comme pour les autres projets.
    const onN = await readAll(w.n);
    expect(onN['Autre projet']).toEqual({ version: '1.6.0', titles: ['Action ordinaire'] });
    expect(Object.keys(onN).sort()).toEqual(['Autre projet', 'Tableau récent']);
    // CONSTAT : version divergente (1.0.0 chez N, 1.2.0 chez A) ; la carte datée n'arrive pas (champs inconnus de la 1.0.0), la simple oui.
    expect(onN['Tableau récent']!.version).toBe('1.0.0');
    expect(onN['Tableau récent']!.titles).toEqual(['Carte simple']);
    const failedN = w.n.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
    expect(failedN.map((f) => f.method)).toEqual(['items.create']);
    expect(failedN[0]!.error).toContain('VALIDATION');
    // La file de N n'est pas arrêtée : les opérations suivantes de A arrivent (carte simple, autre projet) ; rien n'est refusé en entier côté A.
    expect(w.a.requireSession().db.all(`SELECT method FROM sync_received WHERE outcome = 'failed'`)).toEqual([]);
    void autre;
    // N ne peut pas saisir de date sur ce tableau (il le voit en 1.0.0) : refus clair, rien d'écrit.
    await expect(w.n.call('items.create', { projectId: tab.id, typeKey: 'carte', title: 'Depuis N', fields: { echeance: '2026-12-01' } })).rejects.toMatchObject({ code: 'VALIDATION' });
  }, 300_000);
});
