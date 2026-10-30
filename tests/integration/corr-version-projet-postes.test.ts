/**
 * CORR-VERSION-PROJET, étape 2 : la création d'un projet porte la version de méthode avec laquelle elle a été faite.
 * Postes simulés dans un seul processus (jamais deux PC) : A (code courant), N (application ANCIENNE : son code ne connaît
 * pas la « Tableau libre » 1.2.0, sa ligne manque), un point (code courant ou ancien). Montage de `tl1-poste-ancien.test.ts`
 * (recopié : mêmes postes anciens et même ronde de synchronisation, rien d'importé d'un autre essai).
 * (i) poste ancien : refus net, rien de créé, cascade ; (ii) poste à jour : rien ne change ; (iii) tous les chemins
 * d'appel ; (iv) point ancien ; (v) opération déjà enregistrée sans version : rejouée comme avant.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { newId } from '../../src/core/domain/ids';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const REFUS = 'Ce poste doit être mis à jour pour créer ce projet.';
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

const current = (name: string, secrets: MemorySecretStore = new MemorySecretStore()): BackendApp =>
  env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets });

/** Application dont le code ne contient pas la 1.2.0 : modules rechargés avec une liste de méthodes fournies sans elle. */
async function oldApp(name: string, secrets: MemorySecretStore = new MemorySecretStore()): Promise<BackendApp> {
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
    secrets,
    modules: oldModules,
  });
  oldApps.push(x);
  return x;
}

/**
 * Poste qui n'a jamais reçu la ligne de la 1.2.0 : levée des déclencheurs d'immuabilité le temps de retirer la ligne dans
 * cette base d'essai seulement, puis remise à l'identique (la base reste conforme à son schéma).
 */
function dropRow(x: BackendApp): void {
  const db = x.requireSession().db;
  const triggers = db.all<{ name: string; sql: string }>(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'method_versions'`);
  for (const t of triggers) db.run(`DROP TRIGGER "${t.name}"`);
  db.run(`DELETE FROM method_versions WHERE method_key = 'builtin.board' AND version = '1.2.0'`);
  for (const t of triggers) db.run(t.sql);
}

interface Options {
  /** N : application ancienne sans la ligne de la 1.2.0 (défaut), ou application courante. */
  n?: 'ancien-sans-ligne' | 'courant';
  /** Le point est une application ancienne dont la ligne manque. */
  pointAncien?: boolean;
}

async function world(opts: Options = {}) {
  env = testEnv();
  const root = env.root;
  const a = current('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = opts.pointAncien ? await oldApp('Point') : current('Point');
  const pointDir = join(root, 'point');
  // Un point ancien est servi par le graphe de modules rechargé de son application (le port de rejeu y est inscrit).
  const point = opts.pointAncien
    ? { ...(await import('../../src/backend/sync-server/authority')), ...(await import('../../src/backend/sync-server/server')) }
    : { openPointWorkspace, PointAuthority, createSyncServer };
  await point.openPointWorkspace(p, pointDir, archive);
  authority = new point.PointAuthority(p, pointDir);
  server = point.createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  // Le point devient « ancien » après l'inscription de A (l'inscription compare les tables de méthodes).
  if (opts.pointAncien) dropRow(p);
  const token = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
  const ancienN = (opts.n ?? 'ancien-sans-ligne') === 'ancien-sans-ligne';
  // Le coffre de N (identité du poste, jeton) survit à sa mise à jour : même instance rendue au code courant.
  const nSecrets = new MemorySecretStore();
  const n = ancienN ? await oldApp('N-ancien', nSecrets) : current('N', nSecrets);
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  if (ancienN) dropRow(n);
  return { a, p, n, nina, camille, url, nSecrets };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
  return run;
};
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  for (const x of [w.n, w.a, w.n, w.a]) await sync(x);
};

const rowsOf = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const failedMethods = (x: BackendApp) => rowsOf<{ method: string }>(x, `SELECT method FROM sync_received WHERE outcome = 'failed' ORDER BY rowid`).map((r) => r.method);
const appliedMethods = (x: BackendApp) => rowsOf<{ method: string }>(x, `SELECT method FROM sync_received WHERE outcome = 'applied' ORDER BY rowid`).map((r) => r.method);
const failedTexts = (x: BackendApp) => rowsOf<{ error: string }>(x, `SELECT error FROM sync_received WHERE outcome = 'failed'`).map((r) => r.error);
const projectNames = (x: BackendApp) => rowsOf<{ name: string }>(x, 'SELECT name FROM projects ORDER BY name').map((r) => r.name);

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
  const datee = await w.a.call('items.create', { projectId: tab.id, typeKey: 'carte', title: 'Carte datée', fields: { responsable: 'Camille', echeance: '2026-11-20' } });
  await w.a.call('items.create', { projectId: tab.id, typeKey: 'carte', title: 'Carte simple', fields: { description: 'Texte' } });
  await settle(w);
  return { autre, tab, datee };
};

interface OpRow {
  id: string;
  method: string;
  params: string | null;
  created_ids: string;
}
const opsOf = (x: BackendApp, method: string, like = '%') => rowsOf<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? AND params LIKE ? ORDER BY rowid', method, like);

describe('(i) poste ancien : la création est refusée en entier, avec une phrase simple', () => {
  it('N n’a ni le tableau ni ses cartes ; « Autre projet » arrive ; aucun lecteur ne tombe ; aucune opération de A n’est refusée', async () => {
    const w = await world();
    await seed(w);
    // Aucun projet de ce nom chez N, ni au point ancien ou courant : refus net, pas une création dans une autre version.
    expect(projectNames(w.n)).toEqual(['Autre projet']);
    expect(rowsOf(w.n, `SELECT id FROM items WHERE title IN ('Carte datée', 'Carte simple')`)).toEqual([]);
    const onN = await readAll(w.n);
    expect(Object.keys(onN)).toEqual(['Autre projet']);
    expect(onN['Autre projet']).toEqual({ version: '1.6.0', titles: ['Action ordinaire'] });
    // La phrase est dans le motif de l'opération reçue, sans la version ni la clé reçues.
    const creation = rowsOf<{ error: string }>(w.n, `SELECT error FROM sync_received WHERE method = 'projects.create' AND outcome = 'failed'`);
    expect(creation).toHaveLength(1);
    expect(JSON.parse(creation[0]!.error)).toEqual({ code: 'NOT_FOUND', message: REFUS });
    // Liste exacte des opérations reçues non appliquées chez N : la création seule (le point ne remet pas à N le partage ni
    // les cartes d'un projet que N n'a pas ; elles ne sont donc ni appliquées ni échouées chez lui).
    expect(failedMethods(w.n)).toEqual(['projects.create']);
    expect(appliedMethods(w.n)).toEqual(['projects.create', 'access.shareProject', 'items.create']);
    for (const text of failedTexts(w.n)) {
      expect(text).not.toContain('1.2.0');
      expect(text).not.toContain('builtin.board');
    }
    // Rien n'est refusé en entier côté A, rien n'a échoué chez A ni au point.
    expect(rowsOf(w.a, `SELECT method FROM sync_ops WHERE state = 'refused'`)).toEqual([]);
    expect(failedMethods(w.a)).toEqual([]);
    expect(failedMethods(w.p)).toEqual([]);
    expect(projectNames(w.p)).toEqual(['Autre projet', 'Tableau récent']);
  }, 300_000);

  it('cascade : colonne de départ, commentaire, suppression puis restauration d’un projet refusé chez N : rien n’est créé, aucune erreur de lecteur', async () => {
    const w = await world();
    const { tab, datee } = await seed(w);
    const columns = await w.a.call('board.createColumns', { projectId: tab.id, viewKey: 'kanban', columns: [{ label: 'À faire', rank: 'G' }] });
    expect(columns.columns).toHaveLength(1);
    await w.a.call('comment.add', { itemId: datee.id, text: 'Un commentaire' });
    const rev = async () => (await w.a.call('projects.get', { id: tab.id })).project.rev;
    await w.a.call('projects.delete', { id: tab.id, rev: await rev() });
    await w.a.call('projects.restore', { id: tab.id, rev: await rev() });
    await settle(w);
    expect(projectNames(w.n)).toEqual(['Autre projet']);
    for (const table of ['board_columns', 'card_comments', 'items']) {
      const n = rowsOf<{ n: number }>(w.n, `SELECT COUNT(*) AS n FROM ${table} WHERE project_id = ?`, tab.id)[0]?.n ?? 0;
      expect(n, `${table} chez N`).toBe(0);
    }
    // Les opérations dépendantes ne sont appliquées nulle part chez N ; le motif des refus ne répète ni la version ni la clé.
    expect(failedMethods(w.n)).toEqual(['projects.create']);
    for (const m of ['board.createColumns', 'comment.add', 'projects.delete', 'projects.restore']) expect(appliedMethods(w.n), m).not.toContain(m);
    for (const text of failedTexts(w.n)) {
      expect(text).not.toContain('1.2.0');
      expect(text).not.toContain('builtin.board');
    }
    await readAll(w.n);
    // A et le point portent tout.
    expect(projectNames(w.p)).toEqual(['Autre projet', 'Tableau récent']);
    expect(rowsOf(w.p, `SELECT id FROM board_columns WHERE project_id = ?`, tab.id)).toHaveLength(1);
    expect(failedMethods(w.p)).toEqual([]);
  }, 300_000);
});

describe('(ii) poste à jour : le comportement est inchangé', () => {
  it('la ligne est présente : projet identique chez A et N, mêmes lignes de phases, de colonnes de départ et d’historique que sans le correctif', async () => {
    const w = await world({ n: 'courant' });
    const tab = await w.a.call('projects.create', { name: 'Tableau stable', methodKey: 'builtin.board' });
    const flux = await w.a.call('projects.create', { name: 'Projet à étapes', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: tab.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.shareProject', { projectId: flux.id, accountId: w.nina.id, level: 'write' });
    await settle(w);
    const snapshot = (x: BackendApp, id: string) => ({
      version: rowsOf<{ method_version: string }>(x, 'SELECT method_version FROM projects WHERE id = ?', id)[0]!.method_version,
      phases: rowsOf(x, 'SELECT COUNT(*) AS n FROM project_phases WHERE project_id = ?', id)[0],
      columns: rowsOf(x, 'SELECT COUNT(*) AS n FROM board_columns WHERE project_id = ?', id)[0],
      events: rowsOf(x, `SELECT action FROM events WHERE project_id = ? ORDER BY action`, id).map((e) => (e as { action: string }).action),
    });
    for (const [id, expected] of [
      [tab.id, { version: '1.2.0', phases: { n: 0 }, columns: { n: 0 }, events: ['access.assigned', 'access.assigned', 'created'] }],
      [flux.id, { version: '1.6.0', phases: { n: 0 }, columns: { n: 5 }, events: ['access.assigned', 'access.assigned', 'created'] }],
    ] as const) {
      expect(snapshot(w.a, id)).toEqual(expected);
      expect(snapshot(w.n, id)).toEqual(expected);
      expect(snapshot(w.p, id)).toEqual(expected);
    }
    expect(failedMethods(w.n)).toEqual([]);
    expect(failedMethods(w.p)).toEqual([]);
  }, 300_000);
});

describe('(iii) tous les chemins d’appel journalisent la version', () => {
  it('avec version explicite : telle quelle, sans clé en double ; sans version : la version résolue ; méthode simple et Tableau libre', async () => {
    const w = await world({ n: 'courant' });
    for (const [name, extra] of [
      ['Assistant', { methodKey: 'builtin.board', methodVersion: '1.0.0' }],
      ['Nouveau tableau', { methodKey: 'builtin.board' }],
      ['Méthode simple', { methodKey: 'builtin.simple' }],
    ] as const) {
      const created = await w.a.call('projects.create', { name, ...extra });
      await w.a.call('access.shareProject', { projectId: created.id, accountId: w.nina.id, level: 'read' });
    }
    const params = (name: string) => JSON.parse(opsOf(w.a, 'projects.create', `%${name}%`)[0]!.params!) as Record<string, unknown>;
    expect(params('Assistant')).toEqual({ name: 'Assistant', methodKey: 'builtin.board', methodVersion: '1.0.0' });
    expect(params('Nouveau tableau')).toEqual({ name: 'Nouveau tableau', methodKey: 'builtin.board', methodVersion: '1.2.0' });
    expect(params('Méthode simple')).toEqual({ name: 'Méthode simple', methodKey: 'builtin.simple', methodVersion: '1.6.0' });
    await settle(w);
    const versions = (x: BackendApp) => rowsOf<{ name: string; method_version: string }>(x, 'SELECT name, method_version FROM projects ORDER BY name');
    expect(versions(w.n)).toEqual(versions(w.a));
    expect(versions(w.p)).toEqual(versions(w.a));
  }, 300_000);
});

describe('(iv) point ancien : A est plus récent que le point', () => {
  it('le point refuse durablement la création, la synchronisation continue ; ce que A voit est assertée', async () => {
    const w = await world({ pointAncien: true, n: 'courant' });
    await w.a.call('projects.create', { name: 'Tableau récent', methodKey: 'builtin.board' });
    const autre = await w.a.call('projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: autre.id, accountId: w.nina.id, level: 'read' });
    const run = await sync(w.a);
    expect(run.refused).toBeGreaterThanOrEqual(1);
    const refused = rowsOf<{ method: string; error: string | null }>(w.a, `SELECT method, error FROM sync_ops WHERE state = 'refused' ORDER BY rowid`);
    expect(refused.map((r) => r.method)).toContain('projects.create');
    // Le point n'a pas créé le projet dans une autre version ; l'autre projet est arrivé (la file continue).
    expect(projectNames(w.p)).toEqual(['Autre projet']);
    await settle(w);
    expect(projectNames(w.n)).toEqual(['Autre projet']);
    expect(projectNames(w.a)).toEqual(['Autre projet', 'Tableau récent']); // le projet de A reste local
    expect(autre.id).toBeTruthy();
    // Aucune opération de A n'a laissé le point répondre sur la version ni la clé reçues.
    expect(JSON.stringify(refused)).not.toContain('1.2.0');
    const log = rowsOf<{ message: string | null }>(w.p, `SELECT message FROM sync_authority_log WHERE status = 'refused'`);
    expect(log.map((l) => l.message)).toContain(REFUS);
    const status = await w.a.call('sync.status');
    expect(JSON.stringify(status)).not.toContain('builtin.board@');
  }, 300_000);
});

describe('(v) compatibilité : une opération déjà enregistrée sans version se rejoue comme avant', () => {
  it('forme exacte relevée par TL1 {name, methodKey} : appliquée sans erreur chez un poste à jour, avec la dernière version publiée', async () => {
    const w = await world({ n: 'courant' });
    const modele = await w.a.call('projects.create', { name: 'Modèle', methodKey: 'builtin.board' });
    await settle(w);
    const original = opsOf(w.a, 'projects.create', '%Modèle%')[0]!;
    const ids = (JSON.parse(original.created_ids) as string[]).map(() => newId());
    // Injection dans la file de A (un journal d'avant le correctif) : la forme exacte sans version.
    w.a.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
       SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
      'op-ancienne-sans-version',
      JSON.stringify({ name: 'Tableau récent', methodKey: 'builtin.board' }),
      JSON.stringify(ids),
      original.id,
    );
    await settle(w);
    // Le point (code courant, ligne présente) rejoue l'opération : la dernière version publiée, comme avant le correctif. Le
    // projet n'est partagé avec personne : N ne le reçoit pas (rien d'échoué).
    expect(rowsOf(w.p, `SELECT method_version FROM projects WHERE name = 'Tableau récent'`)).toEqual([{ method_version: '1.2.0' }]);
    expect(rowsOf(w.p, `SELECT id FROM projects WHERE id = ?`, ids[0])).toHaveLength(1);
    for (const x of [w.p, w.n]) expect(failedMethods(x)).toEqual([]);
    expect(rowsOf(w.a, `SELECT state FROM sync_ops WHERE id = 'op-ancienne-sans-version'`)).toEqual([{ state: 'applied' }]);
    expect(modele.id).toBeTruthy();
  }, 300_000);
});

describe('étape 4 : que devient un poste après sa mise à jour ? (leçon 8 : la phrase du refus doit rester vraie)', () => {
  it('CONSTAT : N est mis à jour (le code courant ouvre son espace et ajoute la ligne de la 1.2.0) ; après une, deux, trois rondes, le projet refusé n’arrive PAS tout seul ; A ne le renvoie pas', async () => {
    const w = await world();
    const { nina } = w;
    await seed(w);
    expect(projectNames(w.n)).toEqual(['Autre projet']);
    // Mise à jour de N : un code courant ouvre le même espace (même dossier, mêmes réglages).
    const directory = join(env.root, 'espaces', 'N');
    w.n.dispose();
    const mis = current('N-ancien', w.nSecrets);
    await mis.call('workspace.open', { directory });
    await mis.call('access.selectAccount', { accountId: nina.id });
    expect(rowsOf(mis, `SELECT status FROM method_versions WHERE method_key = 'builtin.board' AND version = '1.2.0'`), 'la ligne de la 1.2.0 est ajoutée à l’ouverture').toEqual([{ status: 'published' }]);
    const state = async () => ({
      noms: projectNames(mis),
      echecs: failedMethods(mis),
      enFile: rowsOf<{ n: number }>(w.a, `SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)[0]!.n,
    });
    const rondes: Array<Awaited<ReturnType<typeof state>>> = [];
    for (let i = 0; i < 3; i++) {
      await sync(mis);
      await sync(w.a);
      await sync(mis);
      rondes.push(await state());
    }
    // RÉSULTAT NOMMÉ (assertion sur l'état réel) : après mise à jour et trois rondes, le tableau n'est toujours pas chez N,
    // l'opération reste « reçue non appliquée » et A n'a rien à renvoyer. Aucune reprise n'existe aujourd'hui.
    for (const r of rondes) {
      expect(r.noms).toEqual(['Autre projet']);
      expect(r.echecs).toEqual(['projects.create']);
      expect(r.enFile).toBe(0);
    }
    expect(projectNames(w.a)).toEqual(['Autre projet', 'Tableau récent']);
    expect(rowsOf(mis, `SELECT id FROM items WHERE title IN ('Carte datée', 'Carte simple')`)).toEqual([]);
    // Ni rejouer, ni réaligner par un geste existant : le tableau reste absent chez N tant qu'une reprise n'est pas faite.
    mis.dispose();
  }, 300_000);
});
