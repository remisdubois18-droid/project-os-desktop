/**
 * CORR-VERSION-PROJET, étape 2 (leçon D-60 (14) 2) : opération `projects.create` FORGÉE, essayée au point et chez un second
 * poste. Une copie forgée d'une vraie création porte une version inexistante, en brouillon, d'une autre clé de méthode, une
 * forme hostile, un identifiant imposé d'un autre projet, trop ou trop peu d'identifiants, une version dépréciée, ou une
 * version inconnue avec un code déjà pris. Chaque cas est refusé EN ENTIER, au point (opération envoyée par A) et chez N
 * (rejeu direct par le port de synchronisation, comme le fait la réception) ; la phrase du refus ne répète ni la version
 * ni la clé reçues ; un compte à lecture partielle ne lit ni la phrase, ni la version, ni la clé, ni le code forgé.
 * Montage et fonction `forge` de `corr-audit-47-tableau-rejeu.test.ts` (recopiés). Postes simulés, jamais deux PC.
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
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const REFUS = 'Ce poste doit être mis à jour pour créer ce projet.';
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
  const wrapped: BackendModule[] = BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
  const x = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: wrapped });
  return { x, contexts };
}

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const draft = await a.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.brouillon', name: 'Essai brouillon' });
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
  return { a, p, n: n.x, ctxN: n.contexts, nina, camille, draftVersion: draft.version };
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
/** Tables de données touchées par une création de projet (sans heures) : un refus ne doit y laisser aucune ligne de plus. */
const counts = (x: BackendApp) => ({
  projects: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM projects')[0]!.n,
  phases: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM project_phases')[0]!.n,
  columns: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM board_columns')[0]!.n,
  events: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM events')[0]!.n,
  applied: rowsOf<{ n: number }>(x, `SELECT COUNT(*) AS n FROM sync_received WHERE outcome = 'applied'`)[0]!.n,
});
const projectsOf = (x: BackendApp) => rowsOf<{ id: string; name: string; method_key: string; method_version: string; code: string | null }>(x, 'SELECT id, name, method_key, method_version, code FROM projects ORDER BY name');

interface OpRow {
  id: string;
  method: string;
  params: string | null;
  created_ids: string;
}
const opsOf = (x: BackendApp, method: string, like = '%') => rowsOf<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? AND params LIKE ? ORDER BY rowid', method, like);
const forge = (a: BackendApp, from: OpRow, id: string, params: unknown, createdIds: string[]): void => {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    JSON.stringify(params),
    JSON.stringify(createdIds),
    from.id,
  );
};
const stateOf = (a: BackendApp, id: string) => {
  const r = rowsOf<{ state: string; error: string | null }>(a, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string; message: string }) : undefined } : undefined;
};

/** Cas de versions forgées : [titre, clé de méthode, version, code attendu du refus]. */
const VERSION_CASES: Array<[string, string, string, 'NOT_FOUND']> = [
  ['version inexistante', 'builtin.board', '9.9.9', 'NOT_FOUND'],
  ['version d’une autre clé de méthode (1.6.0 est celle de la méthode simple)', 'builtin.board', '1.6.0', 'NOT_FOUND'],
  ['blanc de fin', 'builtin.board', '1.2.0 ', 'NOT_FOUND'],
  ['blanc de début', 'builtin.board', ' 1.2.0', 'NOT_FOUND'],
  ['remontée de dossier', 'builtin.board', '../../1.2.0', 'NOT_FOUND'],
  ['signes de commande', 'builtin.board', '1.2.0;rm -rf /', 'NOT_FOUND'],
  ['lettres d’un autre alphabet', 'builtin.board', '１.２.０', 'NOT_FOUND'],
  ['« latest »', 'builtin.board', 'latest', 'NOT_FOUND'],
  ['majuscule', 'builtin.board', 'V1.2.0', 'NOT_FOUND'],
  ['32 signes sans valeur', 'builtin.board', '9'.repeat(32), 'NOT_FOUND'],
];

/** Opération reçue, telle que `sync` la rejoue (porte de synchronisation du poste). */
const received = (w: Awaited<ReturnType<typeof world>>, id: string, params: unknown, createdIds: string[]) =>
  w.ctxN.get('sync')!.capture.replay({ id, method: 'projects.create', params, createdIds, accountId: w.camille.id, accountName: w.camille.name, at: new Date().toISOString(), source: 'received' } as never);

/** Textes lisibles par un compte à lecture partielle (Nina ne lit pas le projet forgé) : aucune trace du refus ni du forgé. */
async function readableTexts(x: BackendApp): Promise<string> {
  // Un refus de droit est lui aussi un texte lisible : il compte dans ce que le compte limité voit.
  const read = async (f: () => Promise<unknown>) => f().catch((e: Error) => e.message);
  const parts = [
    await read(() => x.call('history.list', {})),
    await read(() => x.call('portfolio.overview', { today: '2026-10-30' })),
    await read(() => x.call('sync.status')),
    await read(() => x.call('sync.conflicts', {})),
    rowsOf(x, 'SELECT error FROM sync_ops WHERE error IS NOT NULL'),
  ];
  return JSON.stringify(parts);
}

describe('opération projects.create forgée : refusée en entier au point et chez un second poste', () => {
  it.each(VERSION_CASES)('%s : aucune ligne écrite, phrase fixe sans la version ni la clé reçues', async (_title, methodKey, version, code) => {
    const w = await world();
    const modele = await w.a.call('projects.create', { name: 'Modèle', methodKey: 'builtin.board' });
    await w.a.call('access.shareProject', { projectId: modele.id, accountId: w.nina.id, level: 'read' });
    await settle(w);
    const original = opsOf(w.a, 'projects.create', '%Modèle%')[0]!;
    const ids = (JSON.parse(original.created_ids) as string[]).map(() => newId());
    const params = { name: 'Forgé', code: 'CODE-FORGE', methodKey, methodVersion: version };
    const before = { p: counts(w.p), n: counts(w.n) };

    // Au point : la copie forgée part de la file de A.
    forge(w.a, original, 'op-forgee-version', params, ids);
    await sync(w.a);
    expect(stateOf(w.a, 'op-forgee-version')).toMatchObject({ state: 'refused', error: { code, message: REFUS } });
    await settle(w);
    for (const x of [w.p, w.n]) expect(projectsOf(x).map((r) => r.name), 'aucun projet forgé').toEqual(['Modèle']);
    expect(counts(w.p)).toEqual(before.p);
    expect(rowsOf(w.p, 'SELECT message FROM sync_authority_log WHERE status = ?', 'refused').map((r) => (r as { message: string }).message)).toEqual([REFUS]);

    // Chez N : rejeu direct de la même opération reçue.
    const r = await received(w, 'op-forgee-version-n', params, ids);
    expect(r).toMatchObject({ ok: false, error: { code, message: REFUS } });
    expect(projectsOf(w.n).map((x) => x.name)).toEqual(['Modèle']);
    expect(counts(w.n)).toEqual(before.n);
    expect(rowsOf(w.n, `SELECT id FROM projects WHERE id = ?`, ids[0])).toEqual([]);

    // Aucun conflit « code de projet » n'est créé ni présenté, aucun texte forgé n'est repris.
    for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
    expect(JSON.stringify(r)).not.toContain('CODE-FORGE');
    // Leçon 1 : le refus n'écrit aucun événement (nombre avant et après, au point et chez N).
    expect(counts(w.p).events).toBe(before.p.events);
    expect(counts(w.n).events).toBe(before.n.events);
    const seen = await readableTexts(w.n);
    for (const fragment of [REFUS, 'CODE-FORGE', 'Forgé', version.trim(), 'essai.brouillon']) {
      if (fragment.length > 2) expect(seen, `texte lisible par un compte limité : « ${fragment} »`).not.toContain(fragment);
    }
  }, 300_000);

  it('version en brouillon : refusée en entier avec la même phrase fixe', async () => {
    const w = await world();
    const modele = await w.a.call('projects.create', { name: 'Modèle', methodKey: 'builtin.board' });
    await w.a.call('access.shareProject', { projectId: modele.id, accountId: w.nina.id, level: 'read' });
    await settle(w);
    const original = opsOf(w.a, 'projects.create', '%Modèle%')[0]!;
    const ids = (JSON.parse(original.created_ids) as string[]).map(() => newId());
    const params = { name: 'Forgé brouillon', methodKey: 'essai.brouillon', methodVersion: w.draftVersion };
    // Le brouillon est local à A (une version non publiée ne se réplique pas) : il n'existe ni au point ni chez N.
    const before = { p: counts(w.p), n: counts(w.n) };
    forge(w.a, original, 'op-forgee-brouillon', params, ids);
    await sync(w.a);
    expect(stateOf(w.a, 'op-forgee-brouillon')).toMatchObject({ state: 'refused', error: { code: 'NOT_FOUND', message: REFUS } });
    const r = await received(w, 'op-forgee-brouillon-n', params, ids);
    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_FOUND', message: REFUS } });
    expect(counts(w.p)).toEqual(before.p);
    expect(counts(w.n)).toEqual(before.n);
    expect(modele.id).toBeTruthy();
  }, 300_000);

  it('version inconnue avec un code déjà pris : le refus est celui de la version (NOT_FOUND), jamais un conflit de code', async () => {
    const w = await world();
    const pris = await w.a.call('projects.create', { name: 'Code pris', code: 'PRIS-1', methodKey: 'builtin.board' });
    await w.a.call('access.shareProject', { projectId: pris.id, accountId: w.nina.id, level: 'read' });
    await settle(w);
    const original = opsOf(w.a, 'projects.create', '%Code pris%')[0]!;
    const ids = (JSON.parse(original.created_ids) as string[]).map(() => newId());
    const params = { name: 'Forgé', code: 'PRIS-1', methodKey: 'builtin.board', methodVersion: '9.9.9' };
    forge(w.a, original, 'op-forgee-code-pris', params, ids);
    await sync(w.a);
    expect(stateOf(w.a, 'op-forgee-code-pris')).toMatchObject({ state: 'refused', error: { code: 'NOT_FOUND', message: REFUS } });
    const r = await received(w, 'op-forgee-code-pris-n', params, ids);
    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_FOUND', message: REFUS } });
    for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
    expect(projectsOf(w.p).map((x) => x.name)).toEqual(['Code pris']);
    expect(projectsOf(w.p)[0]!.id).toBe(pris.id);
  }, 300_000);

  it('version valide mais identifiant imposé d’un autre projet existant : refusée, le projet existant est intact', async () => {
    const w = await world();
    const existant = await w.a.call('projects.create', { name: 'Existant', methodKey: 'builtin.board' });
    await w.a.call('access.shareProject', { projectId: existant.id, accountId: w.nina.id, level: 'read' });
    await w.a.call('items.create', { projectId: existant.id, typeKey: 'carte', title: 'Carte intacte' });
    await settle(w);
    const original = opsOf(w.a, 'projects.create', '%Existant%')[0]!;
    const params = { name: 'Forgé', methodKey: 'builtin.board', methodVersion: '1.2.0' };
    const before = { p: counts(w.p), n: counts(w.n) };
    forge(w.a, original, 'op-forgee-id-autre', params, [existant.id]);
    await sync(w.a);
    expect(stateOf(w.a, 'op-forgee-id-autre')?.state).toBe('refused');
    const r = await received(w, 'op-forgee-id-autre-n', params, [existant.id]);
    expect(r.ok).toBe(false);
    for (const x of [w.p, w.n]) {
      expect(projectsOf(x).map((y) => ({ name: y.name, version: y.method_version }))).toEqual([{ name: 'Existant', version: '1.2.0' }]);
      expect(rowsOf(x, 'SELECT title FROM items')).toEqual([{ title: 'Carte intacte' }]);
    }
    expect(counts(w.p)).toEqual(before.p);
    expect(counts(w.n)).toEqual(before.n);
  }, 300_000);

  it('version valide, trop peu d’identifiants imposés : refusée (rejeu divergent), aucun projet', async () => {
    const w = await world();
    const modele = await w.a.call('projects.create', { name: 'Modèle', methodKey: 'builtin.board' });
    await w.a.call('access.shareProject', { projectId: modele.id, accountId: w.nina.id, level: 'read' });
    await settle(w);
    const original = opsOf(w.a, 'projects.create', '%Modèle%')[0]!;
    const params = { name: 'Forgé', methodKey: 'builtin.board', methodVersion: '1.2.0' };
    forge(w.a, original, 'op-forgee-sans-id', params, []);
    await sync(w.a);
    expect(stateOf(w.a, 'op-forgee-sans-id')?.state).toBe('refused');
    const r = await received(w, 'op-forgee-sans-id-n', params, []);
    expect(r.ok).toBe(false);
    for (const x of [w.p, w.n]) expect(projectsOf(x).map((y) => y.name)).toEqual(['Modèle']);
  }, 300_000);

  it('CONSTAT (comportement existant, sans lien avec la version) : trop d’identifiants imposés avec une version valide ne refuse pas ; le projet prend le premier, le surplus n’est jamais utilisé', async () => {
    const w = await world();
    const modele = await w.a.call('projects.create', { name: 'Modèle', methodKey: 'builtin.board' });
    await w.a.call('access.shareProject', { projectId: modele.id, accountId: w.nina.id, level: 'read' });
    await settle(w);
    const original = opsOf(w.a, 'projects.create', '%Modèle%')[0]!;
    const [premier, surplus] = [newId(), newId()];
    forge(w.a, original, 'op-forgee-surplus', { name: 'Forgé', methodKey: 'builtin.board', methodVersion: '1.2.0' }, [premier, surplus]);
    await sync(w.a);
    expect(stateOf(w.a, 'op-forgee-surplus')?.state).toBe('applied');
    expect(rowsOf(w.p, 'SELECT id, method_version FROM projects WHERE name = ?', 'Forgé')).toEqual([{ id: premier, method_version: '1.2.0' }]);
    expect(rowsOf(w.p, 'SELECT id FROM projects WHERE id = ?', surplus)).toEqual([]);
  }, 300_000);

  it('version dépréciée, forgée : refus inchangé (décision D4 par défaut), aucun projet ; la file continue', async () => {
    const w = await world();
    await w.a.call('methods.publish', { key: 'essai.brouillon', version: w.draftVersion });
    await w.a.call('methods.deprecate', { key: 'essai.brouillon', version: w.draftVersion, reason: 'Remplacée' });
    const modele = await w.a.call('projects.create', { name: 'Modèle', methodKey: 'builtin.board' });
    await w.a.call('access.shareProject', { projectId: modele.id, accountId: w.nina.id, level: 'read' });
    await settle(w);
    const original = opsOf(w.a, 'projects.create', '%Modèle%')[0]!;
    const ids = (JSON.parse(original.created_ids) as string[]).map(() => newId());
    const params = { name: 'Forgé déprécié', methodKey: 'essai.brouillon', methodVersion: w.draftVersion };
    forge(w.a, original, 'op-forgee-depreciee', params, ids);
    const apres = await w.a.call('projects.create', { name: 'Après', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: apres.id, accountId: w.nina.id, level: 'read' });
    await sync(w.a);
    expect(stateOf(w.a, 'op-forgee-depreciee')?.state).toBe('refused');
    const r = await received(w, 'op-forgee-depreciee-n', params, ids);
    expect(r.ok).toBe(false);
    await settle(w);
    for (const x of [w.p, w.n]) expect(projectsOf(x).map((y) => y.name)).toEqual(['Après', 'Modèle']);
    expect(modele.id).toBeTruthy();
  }, 300_000);
});
