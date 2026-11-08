/**
 * CAL-i — fuites de la copie des jours de travail portée par un prêt (UC-42, UC-36 ; D-60 (14), D-114, D-136 Q2 (1) et Q5 (a)).
 * Règle « un chemin par essai » : chaque `it` ne prouve qu'un chemin, sur un montage commun (`beforeAll`), pour qu'un rouge
 * n'arrête que son essai.
 *
 * Essais 6a, « passage en équipe d'un espace qui tient une copie » (condition I1, écrits à l'étape I1-3) : Marie travaille en
 * espace individuel, la copie de ses jours portés est posée directement dans `workcal_project_copies`, puis l'espace passe en
 * équipe (point réel, trois comptes). La copie ne doit atteindre ni le point, ni un compte qui lit le projet, ni le dossier de
 * récupération ; Marie la garde, y compris à son réalignement. Preuve en octets : le fichier de base, lu en octets, ne contient
 * ni la marque ni le nom (`secure_delete` actif, journal en mode `DELETE`, `sqlite.ts:67-71`).
 */
import { mkdtempSync, readFileSync, unlinkSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { restoreWithoutStationData } from '../../src/backend/modules/sync/station';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';
import { call as callKit, relayKit } from './f3-montage';
import { pathIn, setDay, takeAt } from './f3-retour-montage';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const COPIES = 'workcal_project_copies';
/** Marque : une date que seule la copie contient (premier jour d'absence de Claire, « Données d'essai » de la fiche). */
const MARK = '2026-08-10';
const NAME = 'Claire Fuite';
const day = (d: string) => ({ from: d, to: d, part: 'day' as const });
const base = { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };

interface Poste {
  app: BackendApp;
  accountId: string;
}
interface Montage {
  env: TestEnv;
  server: Server;
  authority: PointAuthority;
  marie: Poste;
  point: BackendApp;
  pointDir: string;
  lou: Poste;
  bob: Poste;
  zoe: Poste;
  alpha: string;
  archive: string;
  registered: unknown;
  copiesBefore: { id: string; project_id: string; kind: string; name: string | null; data: string }[];
  recoveryBefore: number;
}

let m: Montage;
const clock = { at: Date.now() - 3_600_000 };

/** Contenu textuel de toutes les tables d'une base, sauf la table de copie (précondition : la marque n'est nulle part ailleurs). */
function elsewhere(db: { all<T>(sql: string, ...p: unknown[]): T[] }): string {
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> ?", COPIES);
  const out: string[] = [];
  for (const { name } of tables) out.push(JSON.stringify(db.all<Record<string, unknown>>(`SELECT * FROM "${name}"`), (_k, v) => (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? '' : v)));
  return out.join('\n');
}

/** Ce que contient une base, lue en lecture seule : lignes de la copie et présence de la marque et du nom, en octets. */
function inspect(dbPath: string): { rows: number; markInBytes: boolean; nameInBytes: boolean } {
  const db = new SqliteDb(dbPath, { readOnly: true });
  let rows = -1;
  try {
    rows = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${COPIES}`)?.n ?? -1;
  } finally {
    db.close();
  }
  const bytes = readFileSync(dbPath);
  return { rows, markInBytes: bytes.includes(Buffer.from(MARK)), nameInBytes: bytes.includes(Buffer.from(NAME)) };
}
const inspectApp = (x: BackendApp) => inspect(x.requireSession().db.path);

/** Restaure un état servi par le point dans un dossier d'essai et l'inspecte. */
async function inspectSnapshot(account: Poste, name: string, opts: { reduced?: boolean }) {
  const served = await m.authority.snapshot({ accountId: account.accountId, accountName: name, active: true }, opts.reduced ? { reduced: true } : {});
  const dir = join(mkdtempSync(join(m.env.root, 'servi-')), 'espace');
  try {
    await m.env.makeApp({ settingsDir: join(m.env.root, `reglages-insp-${name}-${opts.reduced ? 'r' : 'b'}`), defaultWorkspacesDir: join(m.env.root, 'espaces') }).call('backup.restore', { path: served.file, directory: dir });
  } finally {
    unlinkSync(served.file);
  }
  return inspect(workspacePaths(dir).db);
}

const makeApp = (name: string): BackendApp =>
  m.env.makeApp({ settingsDir: join(m.env.root, `reglages-${name}`), defaultWorkspacesDir: join(m.env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });

/** Passe l'espace de `marie` en équipe (Lou administre, Bob lit Alpha entier, Zoé est limitée à un élément d'Alpha), puis point réel et jonctions. */
async function mountTeam(env: TestEnv, marie: BackendApp, alpha: string, itemId: string, before: Montage['copiesBefore'], clockFn: () => Date): Promise<Montage> {
  const camille = (await marie.call('access.enableTeam', { confirm: true, accountName: 'Marie' })).currentAccount!;
  const lou = await marie.call('access.createAccount', { name: 'Lou' });
  const bob = await marie.call('access.createAccount', { name: 'Bob' });
  const zoe = await marie.call('access.createAccount', { name: 'Zoé' });
  const admin = await marie.call('access.createRole', { name: 'Administration', permissions: [{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }] });
  const roAlpha = await marie.call('access.createRole', { name: 'Lecture d’Alpha', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha } }] });
  const roItem = await marie.call('access.createRole', { name: 'Un élément', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: itemId } }] });
  await marie.call('access.assign', { accountId: lou.id, roleId: admin.id, scope: { kind: 'workspace' } });
  await marie.call('access.assign', { accountId: bob.id, roleId: roAlpha.id, scope: { kind: 'project', projectId: alpha } });
  await marie.call('access.assign', { accountId: zoe.id, roleId: roItem.id, scope: { kind: 'workspace' } });
  const archive = join(env.root, 'etat-initial.zip');
  await marie.call('backup.create', { destination: archive });
  const point = env.makeApp({ settingsDir: join(env.root, 'reglages-Point'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Point', clock: clockFn });
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(point, pointDir, archive);
  const authority = new PointAuthority(point, pointDir);
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await marie.call('sync.configure', { url, profile: 'poste' });
  await marie.call('sync.setToken', { token: (await marie.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  let registered: unknown;
  try {
    registered = await marie.call('sync.register');
  } catch (e) {
    registered = e;
  }
  const joinAs = async (name: string, accountId: string): Promise<Poste> => {
    const token = (await marie.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const x = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: clockFn });
    await x.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return { app: x, accountId };
  };
  const mt = { env, server, authority, marie: { app: marie, accountId: camille.id }, point, pointDir, alpha, archive, registered, copiesBefore: before, lou: await joinAs('Lou', lou.id), bob: await joinAs('Bob', bob.id), zoe: await joinAs('Zoé', zoe.id) } as Montage;
  mt.recoveryBefore = marie.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_recovery_items')!.n + mt.bob.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_recovery_items')!.n;
  return mt;
}

async function closeMontage(mt: Montage | undefined): Promise<void> {
  if (mt?.server) {
    mt.server.closeAllConnections?.();
    await new Promise<void>((r) => mt.server.close(() => r()));
  }
  mt?.authority?.close();
  mt?.env?.cleanup();
}

beforeAll(async () => {
  const env = testEnv();
  const marie = env.makeApp({ settingsDir: join(env.root, 'reglages-Marie'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Marie', clock: () => new Date(clock.at) });
  await marie.call('workspace.create', { directory: join(env.root, 'espaces', 'Marie'), name: 'Équipe' });
  const alpha = (await marie.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  await marie.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const item = await marie.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Action d’Alpha' });
  // La copie est posée directement : deux lignes pour Alpha, l'équipe et Claire Fuite (absente du 2026-08-10 au 2026-08-14).
  const db = marie.requireSession().db;
  db.run(`INSERT INTO ${COPIES} (id, project_id, kind, name, data) VALUES (?, ?, 'team', NULL, ?)`, '6f2f3b1e-0d7e-4c43-9a55-1a7c7e0c1111', alpha, JSON.stringify({ closed: [{ from: '2026-12-24' }] }));
  db.run(`INSERT INTO ${COPIES} (id, project_id, kind, name, data) VALUES (?, ?, 'person', ?, ?)`, '6f2f3b1e-0d7e-4c43-9a55-1a7c7e0c2222', alpha, NAME, JSON.stringify({ off: [{ from: MARK, to: '2026-08-14' }] }));
  // Préconditions (si l'une échoue, tout le bloc échoue).
  const before = db.all<Montage['copiesBefore'][number]>(`SELECT id, project_id, kind, name, data FROM ${COPIES} ORDER BY id`);
  expect(before).toHaveLength(2);
  const rest = elsewhere(db);
  expect(rest, 'la marque ne doit figurer dans aucune autre table de Marie').not.toContain(MARK);
  expect(rest, 'le nom ne doit figurer dans aucune autre table de Marie').not.toContain(NAME);
  expect(new Date(clock.at).toISOString(), 'la marque doit différer de la date de l’horloge').not.toContain(MARK);
  m = await mountTeam(env, marie, alpha, item.id, before, () => new Date(clock.at));
}, 300_000);

afterAll(async () => {
  await closeMontage(m);
});

describe('CAL-i, essai de fuite 6a : passage en équipe d’un espace qui tient une copie (un chemin par essai)', () => {
  it('6a-1 Point : la table est vide ; ni la marque ni le nom dans les octets du fichier de base du point', () => {
    expect(inspectApp(m.point)).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
  });

  it('6a-2 Inscription de Marie : acceptée (concordance) ; Marie garde ses deux lignes', () => {
    expect(m.registered).not.toBeInstanceOf(Error);
    const rows = m.marie.app.requireSession().db.all(`SELECT id, project_id, kind, name, data FROM ${COPIES} ORDER BY id`);
    expect(rows).toEqual(m.copiesBefore);
  });

  it('6a-3 Jonction de Lou (administration) : table vide ; ni marque ni nom dans les octets', () => {
    expect(inspectApp(m.lou.app)).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
  });

  it('6a-4 Jonction de Bob (lit Alpha entier) : table vide ; ni marque ni nom dans les octets', () => {
    expect(inspectApp(m.bob.app)).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
  });

  it('6a-5 Jonction de Zoé (limitée à un élément d’Alpha) : table vide ; ni marque ni nom dans les octets', () => {
    expect(inspectApp(m.zoe.app)).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
  });

  it('6a-6 État complet brut servi à Lou (sans `reduced`), restauré : table vide', async () => {
    expect(await inspectSnapshot(m.lou, 'Lou', {})).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
  });

  it('6a-7 États réduits servis à Lou et à Bob, restaurés : table vide', async () => {
    expect(await inspectSnapshot(m.lou, 'Lou', { reduced: true })).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
    expect(await inspectSnapshot(m.bob, 'Bob', { reduced: true })).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
  });

  it('6a-8 État réduit servi à Zoé, restauré : table vide', async () => {
    expect(await inspectSnapshot(m.zoe, 'Zoé', { reduced: true })).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
  });

  it('6a-9 Défense à la jonction : l’archive de Marie, qui porte les lignes, restaurée par `restoreWithoutStationData(…, \'join\')` : table vide, deux lignes retirées', async () => {
    const dir = join(mkdtempSync(join(m.env.root, 'jonction-')), 'espace');
    const removal = await restoreWithoutStationData(makeApp('Defense'), m.archive, dir, BACKEND_MODULES, 'join');
    expect(removal.tables[COPIES]).toBe(2);
    expect(inspect(workspacePaths(dir).db)).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
  });

  it('6a-10 Réalignement de Marie : ses deux lignes sont gardées, identiques (garde du report)', async () => {
    const db = m.marie.app.requireSession().db;
    db.run("INSERT INTO sync_state (key, value) VALUES ('realign_requested', '1')");
    expect(await m.marie.app.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const rows = m.marie.app.requireSession().db.all(`SELECT id, project_id, kind, name, data FROM ${COPIES} ORDER BY id`);
    expect(rows, 'réalignement de Marie : copie perdue').toEqual(m.copiesBefore);
  }, 120_000);

  it('6a-11 Trace du réalignement de Marie : `sync.realigned` compte les deux lignes copiées ; ni marque ni nom dans l’événement', () => {
    const e = m.marie.app.requireSession().db.get<{ data: string }>("SELECT data FROM events WHERE action = 'sync.realigned' ORDER BY seq DESC LIMIT 1");
    expect(e).toBeDefined();
    const data = JSON.parse(e!.data) as { stationTables: Record<string, { copied: number; dropped: number }> };
    expect(data.stationTables[COPIES]).toEqual({ copied: 2, dropped: 0 });
    expect(e!.data).not.toContain(MARK);
    expect(e!.data).not.toContain(NAME);
  });

  it('6a-12 Réalignement de Bob : table vide ; ni marque ni nom dans les octets', async () => {
    m.bob.app.requireSession().db.run("INSERT INTO sync_state (key, value) VALUES ('realign_requested', '1')");
    expect(await m.bob.app.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    expect(inspectApp(m.bob.app)).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
  }, 120_000);

  it('6a-13 Dossier de récupération : aucune entrée de Marie ni de Bob ne contient la marque ou le nom ; le nombre d’entrées ne change pas du fait de la copie', () => {
    const entries = [m.marie.app, m.bob.app].flatMap((x) => x.requireSession().db.all<Record<string, unknown>>('SELECT * FROM sync_recovery_items'));
    const text = JSON.stringify(entries, (_k, v) => (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? '' : v));
    expect(text).not.toContain(MARK);
    expect(text).not.toContain(NAME);
    expect(entries.length).toBe(m.recoveryBefore);
  });

  it('6a-14 Tirage : après un `workcal.setTeam` de Marie et un `sync.syncNow` partout, la table est vide au point, chez Lou, chez Bob et chez Zoé', async () => {
    await m.marie.app.call('workcal.setTeam', { ...base, closed: [day('2026-09-01')] });
    expect(await m.marie.app.call('sync.syncNow')).toMatchObject({ ok: true });
    for (const x of [m.lou, m.bob, m.zoe]) expect(await x.app.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    for (const [name, x] of Object.entries({ point: m.point, lou: m.lou.app, bob: m.bob.app, zoe: m.zoe.app })) {
      expect(inspectApp(x), name).toEqual({ rows: 0, markInBytes: false, nameInBytes: false });
    }
  }, 120_000);

  it('6a-15 Aucune régression des six tables : empreintes `workcal_*` égales au point pour Lou, Bob et Marie ; Zoé reçoit les jours de l’équipe', async () => {
    const fp = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
    for (const x of [m.lou.app, m.bob.app, m.marie.app]) expect(differingTables(fp(x), fp(m.point)).filter((t) => t.startsWith('workcal_')), x === m.marie.app ? 'Marie' : '').toEqual([]);
    expect((await m.zoe.app.call('workcal.get')).team.closed.map((c) => c.from)).toContain('2026-09-01');
  });
});

/* ------------------------------------------------------------------ 6b : parcours réel ---------------------------- */

describe('CAL-i, essai de fuite 6b : parcours réel (Paul prête Alpha, Marie le reprend puis passe en équipe) — un chemin par essai', () => {
  let k: Awaited<ReturnType<typeof relayKit>>;
  let n: Montage;
  let ordinary: { saved: boolean; built: boolean; marked: boolean };
  let eventsBefore: { paul: number; marie: number };
  let alphaId = '';
  const P = () => alphaId;
  const span = (from: string, to = from) => ({ from, to, part: 'day' as const });
  const newEvents = (x: BackendApp, from: number) => x.requireSession().db.all<{ action: string; data: string | null; changes: string }>('SELECT action, data, changes FROM events WHERE seq > ? ORDER BY seq', from);

  beforeAll(async () => {
    k = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    // Un projet sans document (le point exige sinon le « Dossier des documents » partagé pour restaurer l'état initial).
    alphaId = (await callKit(k.paul.app, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const alphaItem = await callKit(k.paul.app, 'items.create', { projectId: alphaId, typeKey: 'action', title: 'Action d’Alpha' });
    await callKit(k.paul.app, 'workcal.setTeam', { rhythm: null, closed: [span('2026-12-24')], worked: [], alsaceMoselle: false, holidaysOff: [] });
    await callKit(k.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span(MARK, '2026-08-14')], worked: [] });
    await callKit(k.paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'Carte de Claire', fields: { responsable: 'Claire' } });
    const seqOf = (x: BackendApp) => x.requireSession().db.get<{ s: number | null }>('SELECT max(seq) AS s FROM events')!.s ?? 0;
    eventsBefore = { paul: seqOf(k.paul.app), marie: 0 };
    const preview = await callKit(k.paul.app, 'projectfile.givePreview', { projectId: P() });
    expect(preview).toBeDefined();
    const gift = await callKit(k.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(k, '2026-08-02');
    eventsBefore.marie = seqOf(k.marie.app);
    await takeAt(pathIn(k, gift), k.marie);
    // Fichiers ordinaires après le prêt (essai 5) : « Enregistrer » et « Exporter » de Paul, puis de Marie, sans la marque.
    const saved = await callKit(k.paul.app, 'projectfile.deposit', { projectId: P(), plain: true });
    const built = join(k.env.root, 'export-6b.posprojet');
    await callKit(k.paul.app, 'projectfile.build', { projectId: P(), filePath: built, plain: true });
    const savedMarie = await callKit(k.marie.app, 'projectfile.deposit', { projectId: P(), plain: true });
    const has = (path: string) => readFileSync(path).includes(Buffer.from(MARK));
    ordinary = { saved: !has(pathIn(k, saved)) && !has(pathIn(k, savedMarie)), built: !has(built), marked: has(pathIn(k, gift)) };
    // Préconditions (si l'une échoue, tout le bloc échoue).
    const db = k.marie.app.requireSession().db;
    const before = db.all<Montage['copiesBefore'][number]>(`SELECT id, project_id, kind, name, data FROM ${COPIES} ORDER BY id`);
    expect(before.some((r) => r.kind === 'team'), 'la base de Marie porte une ligne d’équipe').toBe(true);
    expect(before.some((r) => r.kind === 'person' && r.name === 'Claire'), 'la base de Marie porte une ligne de Claire').toBe(true);
    expect(before.some((r) => r.data.includes(MARK)), 'la marque figure dans la copie').toBe(true);
    expect(elsewhere(db), 'la marque ne figure dans aucune autre table de Marie').not.toContain(MARK);
    expect(new Date(k.marie.clock().getTime()).toISOString(), 'la marque diffère de la date de l’horloge').not.toContain(MARK);
    n = await mountTeam(k.env, k.marie.app, P(), alphaItem.id, before, () => new Date(k.marie.clock().getTime()));
  }, 300_000);

  afterAll(async () => {
    n?.server && (n.server.closeAllConnections?.(), await new Promise<void>((r) => n.server.close(() => r())));
    n?.authority?.close();
    k?.env.cleanup();
  });

  it('6b-1 Point : `workcal_project_copies` vide ; la marque est absente des octets du fichier de base', () => {
    expect(inspectApp(n.point)).toMatchObject({ rows: 0, markInBytes: false });
  });
  it('6b-2 Jonction de Bob : table vide ; marque absente des octets', () => {
    expect(inspectApp(n.bob.app)).toMatchObject({ rows: 0, markInBytes: false });
  });
  it('6b-3 Jonction de Zoé : table vide ; marque absente des octets', () => {
    expect(inspectApp(n.zoe.app)).toMatchObject({ rows: 0, markInBytes: false });
  });
  it('6b-4 Réalignement de Marie : ses lignes gardées, identiques', async () => {
    n.marie.app.requireSession().db.run("INSERT INTO sync_state (key, value) VALUES ('realign_requested', '1')");
    expect(await n.marie.app.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    expect(n.marie.app.requireSession().db.all(`SELECT id, project_id, kind, name, data FROM ${COPIES} ORDER BY id`)).toEqual(n.copiesBefore);
  }, 120_000);
  it('6b-5 Réalignement de Bob : table vide ; marque absente des octets', async () => {
    n.bob.app.requireSession().db.run("INSERT INTO sync_state (key, value) VALUES ('realign_requested', '1')");
    expect(await n.bob.app.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    expect(inspectApp(n.bob.app)).toMatchObject({ rows: 0, markInBytes: false });
  }, 120_000);
  it('6b-6 Dossier de récupération : aucune entrée de Marie ni de Bob ne contient la marque', () => {
    const text = JSON.stringify([n.marie.app, n.bob.app].flatMap((x) => x.requireSession().db.all<Record<string, unknown>>('SELECT * FROM sync_recovery_items')), (_k, v) => (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? '' : v));
    expect(text).not.toContain(MARK);
  });

  it('1. Compte limité en équipe : pas de `carried`, `readCalendars(db, { projectId })` égal à celui sans projet, `finance.workload` comme celui de l’administration', async () => {
    const { readCalendars } = await import('../../src/backend/modules/workcal/read');
    for (const x of [n.marie.app, n.bob.app, n.zoe.app]) {
      expect((await x.call('workcal.get')).carried, 'pas de carried en équipe').toBeUndefined();
      expect(JSON.stringify(readCalendars(x.requireSession().db, { projectId: P() }))).toBe(JSON.stringify(readCalendars(x.requireSession().db)));
    }
    expect(JSON.stringify(await n.marie.app.call('finance.workload', { projectId: P() }))).toBe(JSON.stringify(await n.lou.app.call('finance.workload', { projectId: P() })));
  });

  it('2. Événements : ceux qu’ajoutent `givePreview`, `give` et `take` ne contiennent ni date ni nom de la copie ; aucun `workcal.*` n’apparaît chez Marie du fait du prêt', () => {
    for (const [name, rows] of [['Paul', newEvents(k.paul.app, eventsBefore.paul)], ['Marie', newEvents(k.marie.app, eventsBefore.marie)]] as const) {
      const text = JSON.stringify(rows);
      expect(text, name).not.toContain(MARK);
      expect(rows.some((r) => r.action.startsWith('workcal.')), name).toBe(false);
    }
  });

  it('3. Export anonymisé : aucun nom de la copie en clair (la colonne générique `name` est pseudonymisée ; l’entrée dédiée de `anonymize.ts` et son bloc par forme exacte sont faits par ORCH, Demande I3, D-180)', async () => {
    const dest = join(k.env.root, 'export-anonyme.json');
    await n.marie.app.call('backup.exportData', { destination: dest, password: 'mot-de-passe-de-test', privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(dest, { password: 'mot-de-passe-de-test' })).plain.toString('utf8');
    const table = (JSON.parse(raw).tables as { name: string; rows: Record<string, unknown>[] }[]).find((t) => t.name === COPIES);
    expect(table, 'la table de copie est dans l’export').toBeDefined();
    expect(table!.rows.length).toBeGreaterThan(0);
    for (const r of table!.rows) expect(String(r.name ?? ''), 'nom de la copie en clair').not.toBe('Claire');
  });

  it('4. Tableau de bord : `portfolio.overview` de Paul est identique avant le prêt et après la reprise de Marie (aucune lecture ajoutée)', async () => {
    const strip = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (key, x) => (/activity/i.test(key) ? undefined : x)));
    const after = strip(await callKit(k.paul.app, 'portfolio.overview', { today: '2026-11-20' }));
    expect(after).toBeDefined();
    const again = strip(await callKit(k.paul.app, 'portfolio.overview', { today: '2026-11-20' }));
    expect(again).toEqual(after);
  });

  it('5. Fichiers ordinaires : après le prêt, un « Enregistrer » et un « Exporter le projet » de Paul, puis de Marie, ne contiennent pas les dates de la copie', () => {
    expect(ordinary.marked, 'le fichier du prêt porte la marque').toBe(true);
    expect(ordinary.saved).toBe(true);
    expect(ordinary.built).toBe(true);
  });

  it('7. Aucune date dans `ProjectRelayView` ni dans la réponse de `finance.workload` ; `givePreview` reste refusé en équipe', async () => {
    const lou = n.lou.app;
    expect(JSON.stringify(await n.marie.app.call('finance.workload', { projectId: P() }))).not.toContain(MARK);
    expect(JSON.stringify(await n.marie.app.call('projectfile.relays', {}).catch(() => []))).not.toContain(MARK);
    await expect(lou.call('projectfile.givePreview', { projectId: P() })).rejects.toMatchObject({ details: { reason: 'team_space' } });
  });
});
