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
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { restoreWithoutStationData } from '../../src/backend/modules/sync/station';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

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

beforeAll(async () => {
  const env = testEnv();
  const holder = { env } as Montage;
  m = holder;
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
  const camille = (await marie.call('access.enableTeam', { confirm: true, accountName: 'Marie' })).currentAccount!;
  const lou = await marie.call('access.createAccount', { name: 'Lou' });
  const bob = await marie.call('access.createAccount', { name: 'Bob' });
  const zoe = await marie.call('access.createAccount', { name: 'Zoé' });
  const admin = await marie.call('access.createRole', { name: 'Administration', permissions: [{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }] });
  const roAlpha = await marie.call('access.createRole', { name: 'Lecture d’Alpha', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha } }] });
  const roItem = await marie.call('access.createRole', { name: 'Un élément', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: item.id } }] });
  await marie.call('access.assign', { accountId: lou.id, roleId: admin.id, scope: { kind: 'workspace' } });
  await marie.call('access.assign', { accountId: bob.id, roleId: roAlpha.id, scope: { kind: 'project', projectId: alpha } });
  await marie.call('access.assign', { accountId: zoe.id, roleId: roItem.id, scope: { kind: 'workspace' } });
  const archive = join(env.root, 'etat-initial.zip');
  await marie.call('backup.create', { destination: archive });
  const point = env.makeApp({ settingsDir: join(env.root, 'reglages-Point'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Point', clock: () => new Date(clock.at) });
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
    const x = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
    await x.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return { app: x, accountId };
  };
  Object.assign(holder, {
    server,
    authority,
    marie: { app: marie, accountId: camille.id },
    point,
    pointDir,
    alpha,
    archive,
    registered,
    copiesBefore: before,
    lou: await joinAs('Lou', lou.id),
    bob: await joinAs('Bob', bob.id),
    zoe: await joinAs('Zoé', zoe.id),
  });
  holder.recoveryBefore = marie.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_recovery_items')!.n + holder.bob.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_recovery_items')!.n;
}, 300_000);

afterAll(async () => {
  if (m?.server) {
    m.server.closeAllConnections?.();
    await new Promise<void>((r) => m.server.close(() => r()));
  }
  m?.authority?.close();
  m?.env?.cleanup();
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
