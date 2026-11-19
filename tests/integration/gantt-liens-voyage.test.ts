/**
 * GANTT-LIENS (D-258, CH-128) — le type et le décalage voyagent avec la ligne `links` : deux postes et un point réels (en processus), fichier du projet
 * (`.posprojet`, fait après et avant `core.0018`), export JSON (en clair, anonymisé ou non). Harnais : `d2a-etiquettes-deux-postes` (postes) et
 * `f1a-montage` (fichier du projet).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';
import { poste, recognizes, signerOf } from './f1a-montage';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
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

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
const LINKS = (x: BackendApp) => x.requireSession().db.all<{ id: string; from_id: string; to_id: string; dep_type: string | null; lag_days: number | null }>('SELECT id, from_id, to_id, dep_type, lag_days FROM links ORDER BY id');

function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules });
}

async function world() {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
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
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
  return run;
};
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};

describe('réplication : deux postes et un point', () => {
  it('un lien typé créé sur A, puis changé par links.update sur N, se lit pareil sur A, N et au point ; aucun conflit, aucun échec', async () => {
    const w = await world();
    const pr = await w.a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: pr.id, accountId: w.nina.id, level: 'write' });
    const un = await w.a.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'un' });
    const deux = await w.a.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'deux' });
    const simple = await w.a.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'trois' });
    const link = await w.a.call('links.create', { projectId: pr.id, fromId: deux.id, toId: un.id, kind: 'depends_on', dependencyType: 'ss', lagDays: 2 });
    const plain = await w.a.call('links.create', { projectId: pr.id, fromId: simple.id, toId: deux.id, kind: 'depends_on' });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(LINKS(x).find((l) => l.id === link.id)).toMatchObject({ dep_type: 'ss', lag_days: 2 });
    expect((await w.n.call('links.list', { projectId: pr.id })).find((l) => l.id === link.id)).toMatchObject({ dependencyType: 'ss', lagDays: 2 });

    await w.n.call('links.update', { id: link.id, dependencyType: 'ff', lagDays: -1 });
    await settle(w);
    const point = LINKS(w.p);
    expect(LINKS(w.a)).toEqual(point);
    expect(LINKS(w.n)).toEqual(point);
    expect(point.find((l) => l.id === link.id)).toMatchObject({ dep_type: 'ff', lag_days: -1 });
    expect(point.find((l) => l.id === plain.id)).toMatchObject({ dep_type: null, lag_days: null });
    const onA = await w.a.call('links.list', { projectId: pr.id });
    expect(onA.find((l) => l.id === link.id)).toMatchObject({ id: link.id, dependencyType: 'ff', lagDays: -1 });
    expect(onA.find((l) => l.id === plain.id)).toEqual(plain);
    for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
    for (const x of [w.a, w.n, w.p]) expect(x.requireSession().db.all(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`)).toEqual([]);
    // L'historique de A porte le changement fait sur N (même identifiant de lien).
    const ev = (await w.a.call('history.list', { projectId: pr.id })).find((e) => e.entityKind === 'link' && e.action === 'updated');
    expect(ev).toMatchObject({ entityId: link.id, changes: [{ field: 'dependencyType', before: 'ss', after: 'ff' }, { field: 'lagDays', before: 2, after: -1 }] });
  }, 180_000);
});

describe('fichier du projet (.posprojet)', () => {
  it('déposé puis relu dans un autre espace : le type et le décalage sont gardés, un lien simple reste simple', async () => {
    env = testEnv();
    const paul = (await poste(env, 'Paul')).app;
    const marie = (await poste(env, 'Marie')).app;
    const pr = await paul.call('projects.create', { name: 'Déménagement', methodKey: 'builtin.simple' });
    const a = await paul.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'A' });
    const b = await paul.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'B' });
    const c = await paul.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'C' });
    const typed = await paul.call('links.create', { projectId: pr.id, fromId: b.id, toId: a.id, kind: 'depends_on', dependencyType: 'sf', lagDays: 3 });
    const plain = await paul.call('links.create', { projectId: pr.id, fromId: c.id, toId: b.id, kind: 'depends_on' });
    mkdirSync(join(env.root, 'echanges'), { recursive: true });
    const file = join(env.root, 'echanges', 'projet.posprojet');
    await paul.call('projectfile.build', { projectId: pr.id, filePath: file, plain: true });
    const sha = (await call(marie, 'projectfile.inspect', { filePath: file })).bodySha256;
    await call(marie, 'projectfile.apply', { filePath: file, expected: { bodySha256: sha, signerFingerprint: await signerOf(marie, file) } });
    const listed = await marie.call('links.list', { projectId: pr.id });
    expect(listed.find((l) => l.id === typed.id)).toEqual(typed);
    expect(listed.find((l) => l.id === plain.id)).toEqual(plain);
    expect(LINKS(marie)).toEqual(LINKS(paul));
  }, 180_000);

  it('fichier fait avant la migration core.0018 : refusé par un poste à jour (règle du fichier du projet) ; l’espace d’avant, migré, lit « fin → début, 0 jour »', async () => {
    env = testEnv();
    const sans = BACKEND_MODULES.map((m) => (m.id === 'core' ? { ...m, migrations: m.migrations.filter((x) => !/^core\.0018_/.test(x.id)) } : m));
    const ancien = env.makeApp({ settingsDir: join(env.root, 'reglages-ancien'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Ancien', secrets: new MemorySecretStore(), modules: sans });
    await ancien.call('workspace.create', { directory: join(env.root, 'espaces', 'Ancien'), name: 'Espace ancien' });
    const marie = (await poste(env, 'Marie')).app;
    const pr = await ancien.call('projects.create', { name: 'Avant', methodKey: 'builtin.simple' });
    const a = await ancien.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'A' });
    const b = await ancien.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'B' });
    // Lien écrit comme par une version d'avant (colonnes d'avant).
    ancien.requireSession().db.run('INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)', 'lien-avant', pr.id, b.id, a.id, 'depends_on', '2026-11-01T08:00:00.000Z', 'Ancien');
    mkdirSync(join(env.root, 'echanges'), { recursive: true });
    const file = join(env.root, 'echanges', 'avant.posprojet');
    await ancien.call('projectfile.build', { projectId: pr.id, filePath: file, plain: true });
    await recognizes(marie, file, 'Ancien');
    // Constat (limite écrite au journal) : le fichier du projet exige le même schéma des deux côtés ; un fichier fait par une version d'avant
    // `core.0018` est refusé par un poste à jour (« version plus ancienne », règle existante du fichier du projet), sans rien écrire. Le lien n'est
    // donc jamais lu de travers : il ne passe pas.
    const refused = await call(marie, 'projectfile.inspect', { filePath: file }).then(() => null, (e) => e);
    expect(refused).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/version plus ancienne/) });
    expect(LINKS(marie)).toEqual([]);
    // Le même espace, ouvert par la version à jour (migration), lit le lien « fin → début, 0 jour » (voir aussi `gantt-liens-contrat`).
    await ancien.call('workspace.close');
    const neuf = env.makeApp({ settingsDir: join(env.root, 'reglages-neuf'), secrets: new MemorySecretStore() });
    await neuf.call('workspace.open', { directory: join(env.root, 'espaces', 'Ancien') });
    expect(await neuf.call('links.list', { projectId: pr.id })).toEqual([
      { id: 'lien-avant', projectId: pr.id, fromId: b.id, toId: a.id, kind: 'depends_on', createdAt: '2026-11-01T08:00:00.000Z', createdBy: 'Ancien' },
    ]);
  }, 180_000);
});

describe('export JSON', () => {
  it('en clair, anonymisé ou non : le lien typé porte ses deux champs ; un lien « fin → début, 0 jour » n’en porte aucun', async () => {
    env = testEnv();
    const x = env.makeApp();
    await x.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const pr = await x.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const a = await x.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'A' });
    const b = await x.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'B' });
    const c = await x.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'C' });
    const typed = await x.call('links.create', { projectId: pr.id, fromId: b.id, toId: a.id, kind: 'depends_on', dependencyType: 'ff', lagDays: -2 });
    const plain = await x.call('links.create', { projectId: pr.id, fromId: c.id, toId: b.id, kind: 'depends_on' });
    for (const anonymizeOthers of [false, true]) {
      const dest = join(env.root, `export-${anonymizeOthers ? 'anonyme' : 'complet'}.json`);
      await call(x, 'backup.exportData', { destination: dest, plain: true, ...(anonymizeOthers ? { privacy: { anonymizeOthers: true } } : {}) });
      const doc = JSON.parse(readFileSync(dest, 'utf8')) as { links: Record<string, unknown>[] };
      const t = doc.links.find((l) => l.id === typed.id)!;
      const s = doc.links.find((l) => l.id === plain.id)!;
      expect(t, `export ${anonymizeOthers ? 'anonymisé' : 'complet'}`).toMatchObject({ dependencyType: 'ff', lagDays: -2 });
      expect(s).not.toHaveProperty('dependencyType');
      expect(s).not.toHaveProperty('lagDays');
    }
  }, 120_000);
});
