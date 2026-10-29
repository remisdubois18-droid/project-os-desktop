/**
 * CORR-AUDIT-47, point 3 — une opération forgée dont `fileRef.size` ne correspond pas au contenu déposé ne bloque plus le
 * tirage : le poste traite le contenu servi de taille différente comme introuvable (pièce « fichier absent », opération
 * tolérée), ne le range jamais, et applique les opérations suivantes. Postes simulés dans un seul processus (modèle de
 * `d2b-pieces-deux-postes.test.ts`) : jamais deux PC.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, relative, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { CARD_FILE_MAX_PER_ITEM } from '../../src/core/domain/card-notes';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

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

function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): BackendApp {
  const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => m.createHandlers!(ctx) } : m));
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: wrapped });
}
const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const dirOf = (x: BackendApp) => x.requireSession().info.directory;
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const failedHere = (x: BackendApp) => q<{ method: string; error: string }>(x, `SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

interface Line { id: string; item_id: string; project_id: string; file_name: string; relative_path: string; size: number; sha256: string; added_by: string }
const LINES = (x: BackendApp): Line[] => q<Line>(x, 'SELECT id, item_id, project_id, file_name, relative_path, size, sha256, added_by FROM card_files ORDER BY id');
/** Pièces du projet Alpha seulement : Nina et Rémi ne lisent pas Beta. */
const ALPHA = (w: { alpha: { id: string } }, x: BackendApp): Line[] => LINES(x).filter((l) => l.project_id === w.alpha.id);

function filesOf(directory: string, sub = 'files'): string[] {
  const out: string[] = [];
  const walk = (abs: string) => {
    if (!existsSync(abs)) return;
    for (const name of readdirSync(abs)) {
      const p = join(abs, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(directory, p).split(sep).join('/'));
    }
  };
  walk(join(directory, sub));
  return out.sort();
}

async function world(opts: { modulesN?: readonly BackendModule[] } = {}) {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const remi = await a.call('access.createAccount', { name: 'Rémi' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const writer = await a.call('access.createRole', { name: 'Écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  const ninaAssign = await a.call('access.assign', { accountId: nina.id, roleId: writer.id, scope: { kind: 'project', projectId: alpha.id } });
  await a.call('access.assign', { accountId: remi.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha.id } });
  const cardAlpha = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte Alpha' });
  const cardBeta = await a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Carte Beta' });
  const meeting = await a.call('items.create', { projectId: alpha.id, typeKey: 'reunion', title: 'Copil', fields: { date_reunion: '2026-10-12' } });
  const srcBeta = join(root, 'beta-secret.txt');
  writeFileSync(srcBeta, 'CONTENU CONFIDENTIEL DE BETA');
  await a.call('cardfile.add', { itemId: cardBeta.id, sourcePath: srcBeta });
  const srcAlpha = join(root, 'alpha-initial.txt');
  writeFileSync(srcAlpha, 'CONTENU INITIAL D ALPHA');
  await a.call('cardfile.add', { itemId: cardAlpha.id, sourcePath: srcAlpha });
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
  const join_ = async (name: string, accountId: string, modules?: readonly BackendModule[]) => {
    const x = app(name, modules);
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    await x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return x;
  };
  const n = await join_('N', nina.id, opts.modulesN);
  const r = await join_('R', remi.id);
  const sync = async (x: BackendApp) => {
    const run = await x.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(failedHere(x)).toEqual([]);
    return run;
  };
  const settle = async (...xs: BackendApp[]) => {
    for (let i = 0; i < 3; i++) for (const x of xs) await sync(x);
  };
  return { root, a, n, r, p, pointDir, url, camille, nina, remi, alpha, beta, cardAlpha, cardBeta, meeting, ninaAssign, sync, settle };
}
type World = Awaited<ReturnType<typeof world>>;

const src = (w: World, name: string, content: string | Buffer) => {
  const p = join(w.root, name);
  writeFileSync(p, content);
  return p;
};

interface OpRow { id: string; method: string; params: string | null; created_ids: string }
const opsOf = (x: BackendApp, method: string) => q<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);
function forge(a: BackendApp, from: OpRow, id: string, params: unknown, createdIds: string[]): void {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id, JSON.stringify(params), JSON.stringify(createdIds), from.id,
  );
}

describe('CORR-AUDIT-47 point 3 : taille de fileRef discordante', () => {
  it('l’opération forgée laisse une pièce absente lisible, rien n’est rangé, les opérations suivantes sont appliquées', async () => {
    const w = await world();
    await w.settle(w.a, w.n);
    const second = await w.a.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: 'Seconde carte' });
    const bytes = 'CONTENU LEGITIME DE LA PIECE FORGEE';
    await w.a.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'legitime.txt', bytes) });
    await w.settle(w.a, w.n);
    const genuine = opsOf(w.a, 'cardfile.add').at(-1)!;
    const params = JSON.parse(genuine.params!) as { itemId: string; fileRef: { size: number } };
    expect(params.fileRef.size).toBe(bytes.length);
    const stored = (x: BackendApp) => filesOf(dirOf(x), 'files/.contents');
    const storedBefore = stored(w.n);

    forge(w.a, genuine, 'op-forgee-taille', { ...params, itemId: second.id, fileRef: { ...params.fileRef, size: params.fileRef.size + 1 } }, [newId()]);
    await w.a.call('sync.syncNow');
    await w.a.call('comment.add', { itemId: w.cardAlpha.id, text: 'Écrit après l’opération forgée' });
    await w.a.call('sync.syncNow');
    await w.n.call('sync.syncNow');
    await w.n.call('sync.syncNow');

    const comments = await w.n.call('comment.list', { itemId: w.cardAlpha.id });
    expect(comments.comments.map((c) => c.text)).toContain('Écrit après l’opération forgée');
    const line = LINES(w.n).find((l) => l.item_id === second.id)!;
    expect(line, 'la ligne de la pièce forgée est écrite sur N').toBeDefined();
    expect(line.size).toBe(bytes.length + 1);
    const piece = (await w.n.call('cardfile.list', { itemId: second.id })).files[0]!;
    expect(piece).toMatchObject({ contentHere: false });
    expect(['missing', 'absent']).toContain(piece.state);
    expect(stored(w.n), 'rien de nouveau n’est rangé').toEqual(storedBefore);
    expect(failedHere(w.n)).toEqual([]);
  }, 300_000);
});
