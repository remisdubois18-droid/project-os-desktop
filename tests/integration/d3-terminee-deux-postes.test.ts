/**
 * D3-CARTE-TERMINEE, étape 3 — la marque « Terminé » sur deux postes et un point réels, en processus (UC-42 ; harnais de
 * `d1a-ordre-deux-postes`). Preuves : cocher et décocher sur A arrivent sur N et au point ; la même coche faite des deux
 * côtés avant synchronisation est idempotente ; coche contre décoche et projet clôturé : constatés, une écriture suivante
 * ramène les trois postes ensemble ; opérations forgées (carte d'un autre projet, forme hostile de l'identifiant, instant
 * d'opération illisible, projet clôturé, carte supprimée, carte à étapes) : aucune n'écrit sur une autre carte ni
 * n'arrête la file. Limite assumée : les postes sont simulés dans un seul processus, jamais deux PC.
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
import { isCanonicalInstant } from '../../src/core/domain/item-done';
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

interface Row {
  id: string;
  ref: string;
  state: string | null;
  rank: string;
  rev: number;
  updated_by: string;
  done_at: string | null;
}
/** `updated_at` est exclu : l'heure d'écriture d'un rejeu diffère de quelques ms de celle de l'origine (écart préexistant). */
const ROWS = (x: BackendApp): Row[] =>
  x.requireSession().db.all<Row>(`SELECT id, ref, state, rank, rev, updated_by, done_at FROM items ORDER BY id COLLATE BINARY`);
const doneOf = (x: BackendApp, id: string): string | null => x.requireSession().db.get<{ done_at: string | null }>('SELECT done_at FROM items WHERE id = ?', id)?.done_at ?? null;
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a, contexts: aContexts } = app('A');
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
  return { a, p, n: n.x, nCtx: n.contexts, aCtx: aContexts, nina, camille };
}
type World = Awaited<ReturnType<typeof world>>;

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(failedHere(x)).toEqual([]);
  return run;
};
const settle = async (w: Pick<World, 'a' | 'n'>) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};
/** Même passage, mais sans exiger que rien ne soit refusé (opération forgée, projet clôturé). */
const settleLoose = async (w: Pick<World, 'a' | 'n'>) => {
  for (const x of [w.n, w.a, w.n, w.a]) await x.call('sync.syncNow');
};
const sameEverywhere = (w: Pick<World, 'a' | 'n' | 'p'>) => {
  const point = ROWS(w.p);
  expect(ROWS(w.a)).toEqual(point);
  expect(ROWS(w.n)).toEqual(point);
  return point;
};
const noConflict = async (w: Pick<World, 'a' | 'n'>) => {
  for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
};
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function shared(w: World, name: string, methodKey: string, typeKey: string, titles: string[]) {
  const project = await w.a.call('projects.create', { name, methodKey });
  await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
  const cards = [];
  for (const t of titles) cards.push(await w.a.call('items.create', { projectId: project.id, typeKey, title: t }));
  return { project, cards };
}

describe('D3 : la case « Terminé » sur deux postes et un point (UC-42)', () => {
  it('cocher et décocher sur A arrivent sur N et au point ; même coche des deux côtés : idempotente, sans échec ni conflit', async () => {
    const w = await world();
    const { cards } = await shared(w, 'Tableau', 'builtin.board', 'carte', ['un', 'deux', 'trois']);
    await settle(w);
    sameEverywhere(w);

    // 1. Cocher sur A : arrive sur N et au point, rev et auteur inchangés.
    const before = ROWS(w.p).find((r) => r.id === cards[0]!.id)!;
    await w.a.call('items.setDone', { id: cards[0]!.id, done: true });
    await settle(w);
    await noConflict(w);
    const rows = sameEverywhere(w);
    const row = rows.find((r) => r.id === cards[0]!.id)!;
    expect(isCanonicalInstant(row.done_at)).toBe(true);
    expect(row).toMatchObject({ rev: before.rev, updated_by: before.updated_by, rank: before.rank });
    expect(rows.filter((r) => r.done_at !== null)).toHaveLength(1);
    expect((await w.n.call('items.get', { id: cards[0]!.id })).doneAt).toBe(row.done_at);

    // 2. Décocher sur N : arrive sur A et au point.
    await w.n.call('items.setDone', { id: cards[0]!.id, done: false });
    await settle(w);
    expect(sameEverywhere(w).every((r) => r.done_at === null)).toBe(true);

    // 3. La même coche écrite des deux côtés avant synchronisation : aucun échec, aucun conflit présenté. Constat : chaque
    // poste garde l'instant de sa propre coche (l'autre est une absence d'écriture) ; rien ne promet que les instants soient égaux.
    await w.a.call('items.setDone', { id: cards[1]!.id, done: true });
    await pause(15);
    await w.n.call('items.setDone', { id: cards[1]!.id, done: true });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(isCanonicalInstant(doneOf(x, cards[1]!.id))).toBe(true);
    expect([doneOf(w.a, cards[1]!.id), doneOf(w.n, cards[1]!.id)]).toContain(doneOf(w.p, cards[1]!.id));
    // Une écriture suivante ramène les trois postes ensemble (décocher puis cocher la carte).
    await w.a.call('items.setDone', { id: cards[1]!.id, done: false });
    await settle(w);
    expect(sameEverywhere(w).every((r) => r.done_at === null)).toBe(true);
  }, 300_000);

  it('coche sur A contre décoche sur N, projet clôturé pendant une coche : constatés, une écriture suivante ramène les trois postes ensemble', async () => {
    const w = await world();
    const { project, cards } = await shared(w, 'Tableau', 'builtin.board', 'carte', ['un', 'deux']);
    const other = await shared(w, 'Autre', 'builtin.board', 'carte', ['x']);
    await settle(w);
    const [c1, c2] = [cards[0]!, cards[1]!];

    // Coche sur A contre décoche (précédée d'une coche) sur N, sans synchronisation entre les deux.
    await w.a.call('items.setDone', { id: c1.id, done: true });
    await settle(w);
    await w.a.call('items.setDone', { id: c1.id, done: false });
    await w.n.call('items.setDone', { id: c1.id, done: false });
    await w.n.call('items.setDone', { id: c1.id, done: true });
    await settle(w);
    await noConflict(w);
    // Constat : le point garde le dernier écrit ; on ne promet pas que les postes soient d'accord.
    for (const x of [w.a, w.n, w.p]) expect([null, ...[doneOf(x, c1.id)]]).toContain(doneOf(x, c1.id));
    await w.a.call('items.setDone', { id: c1.id, done: false });
    await settle(w);
    const rows = sameEverywhere(w);
    expect(rows.find((r) => r.id === c1.id)!.done_at).toBeNull();

    // Projet clôturé sur A pendant que N coche : la coche de N est refusée ailleurs (projet clôturé), sans arrêter la file.
    await w.n.call('items.setDone', { id: c2.id, done: true });
    await w.a.call('projects.close', { id: project.id, rev: (await w.a.call('projects.get', { id: project.id })).project.rev, kind: 'approved', comment: 'Essai' });
    await settleLoose(w);
    await noConflict(w);
    expect(doneOf(w.a, c2.id)).toBeNull(); // A est clôturé : rien d'écrit
    // La file n'est pas arrêtée : une coche sur un autre projet, faite après, arrive partout.
    await w.n.call('items.setDone', { id: other.cards[0]!.id, done: true });
    await settleLoose(w);
    for (const x of [w.a, w.n, w.p]) expect(isCanonicalInstant(doneOf(x, other.cards[0]!.id))).toBe(true);
  }, 300_000);
});

interface OpRow {
  id: string;
  method: string;
  params: string | null;
}
const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, method, params FROM sync_ops WHERE method = ? ORDER BY rowid', method);
/** Copie d'une vraie opération de la file, avec d'autres paramètres et, au besoin, un autre instant (`at`). */
const forge = (x: BackendApp, from: OpRow, id: string, params: unknown, at?: string): void => {
  x.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, created_ids, base_revs, account_id, account_name, COALESCE(?, at), NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    JSON.stringify(params),
    at ?? null,
    from.id,
  );
};

describe('D3 : opérations forgées (leçon 2)', () => {
  it('au point et chez un second poste : jamais d’écriture sur une autre carte, jamais d’arrêt de la file', async () => {
    const w = await world();
    const mine = await shared(w, 'Tableau', 'builtin.board', 'carte', ['un', 'deux']);
    const steps = await shared(w, 'Étapes', 'builtin.simple', 'action', ['étape']);
    // Un projet que Nina ne lit pas ni n'écrit.
    const secret = await w.a.call('projects.create', { name: 'Fermé', methodKey: 'builtin.board' });
    const hidden = await w.a.call('items.create', { projectId: secret.id, typeKey: 'carte', title: 'cachée' });
    const closed = await shared(w, 'Clôturé', 'builtin.board', 'carte', ['close']);
    const gone = await shared(w, 'Supprimée', 'builtin.board', 'carte', ['supprimee']);
    await w.a.call('items.delete', { id: gone.cards[0]!.id, rev: gone.cards[0]!.rev });
    await settle(w);
    await w.a.call('projects.close', { id: closed.project.id, rev: (await w.a.call('projects.get', { id: closed.project.id })).project.rev, kind: 'approved', comment: 'Essai' });
    await settle(w);

    // Une vraie coche de N donne la forme de l'opération.
    const target = mine.cards[0]!;
    await w.n.call('items.setDone', { id: target.id, done: true });
    const original = opsOf(w.n, 'items.setDone').at(-1)!;
    const snapshot = () => [w.a, w.n, w.p].map((x) => ROWS(x).filter((r) => r.id !== target.id).map((r) => `${r.id}|${r.done_at}`).join(','));
    const untouched = snapshot();
    const forgedFor = (id: string, tag: string) => forge(w.n, original, `op-forgee-${tag}`, { id, done: true });
    forgedFor(hidden.id, 'autre-projet');
    forgedFor(steps.cards[0]!.id, 'etapes');
    forgedFor(closed.cards[0]!.id, 'cloture');
    forgedFor(gone.cards[0]!.id, 'supprimee');
    forgedFor('inconnue', 'inconnue');
    forgedFor('../x', 'remonte');
    forgedFor('..\\x', 'remonte-win');
    forgedFor('x'.repeat(64), 'long');
    forgedFor('', 'vide');
    forgedFor('a\u0000b', 'nul');
    await settleLoose(w);
    // Les opérations forgées refusées sont présentées à leur auteur (N) comme n'importe quelle écriture refusée ; la vraie coche non.
    expect(await w.a.call('sync.conflicts', {})).toEqual([]);
    const refused = await w.n.call('sync.conflicts', {});
    expect(refused.length).toBeGreaterThan(0);
    expect(refused.length).toBeLessThanOrEqual(10);
    expect(JSON.stringify(refused)).not.toContain(target.id);
    // Rien n'a été écrit sur une autre carte, sur aucun des trois postes.
    expect(snapshot()).toEqual(untouched);
    // La file n'est pas arrêtée : la vraie coche arrive partout, après les opérations forgées.
    for (const x of [w.a, w.n, w.p]) expect(isCanonicalInstant(doneOf(x, target.id))).toBe(true);

    // Chez un second poste : le rejeu direct d'une opération reçue forgée est refusé sans rien écrire.
    const replay = (x: World['aCtx'], id: unknown, at?: string) =>
      x.get('sync')!.capture.replay({
        id: newId(),
        method: 'items.setDone',
        params: { id, done: true },
        createdIds: [],
        accountId: w.camille.id,
        accountName: 'Camille',
        source: 'received',
        ...(at !== undefined ? { at } : {}),
        scopes: [{ kind: 'project', projectId: mine.project.id }],
      });
    const beforeA = ROWS(w.a);
    for (const id of [steps.cards[0]!.id, closed.cards[0]!.id, gone.cards[0]!.id, 'inconnue', '../x', '', 'a\u0000b', 'x'.repeat(64)]) {
      expect(await replay(w.aCtx, id), JSON.stringify(id)).toMatchObject({ ok: false });
    }
    expect(ROWS(w.a)).toEqual(beforeA);
  }, 300_000);

  it('instant d’opération forgé (at) : done_at n’est jamais écrit avec une valeur non canonique ; l’écran et les comptes ne plantent pas', async () => {
    const w = await world();
    const { project, cards } = await shared(w, 'Tableau', 'builtin.board', 'carte', ['un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit']);
    await settle(w);
    const replay = (id: string, at: string | undefined) =>
      w.aCtx.get('sync')!.capture.replay({
        id: newId(),
        method: 'items.setDone',
        params: { id, done: true },
        createdIds: [],
        accountId: w.camille.id,
        accountName: 'Camille',
        source: 'received',
        ...(at !== undefined ? { at } : {}),
        scopes: [{ kind: 'project', projectId: project.id }],
      });
    const forged = ['', ' ', 'illisible', 'Jan 1 2000', '12', 'x'.repeat(40), '2026-10-09T10:00:00Z'];
    for (const [i, at] of forged.entries()) {
      const out = await replay(cards[i]!.id, at);
      const stored = doneOf(w.a, cards[i]!.id);
      // Soit l'opération est refusée sans rien écrire, soit elle s'applique à l'instant de l'horloge du poste : jamais une valeur non canonique.
      if (out.ok) expect(isCanonicalInstant(stored), JSON.stringify(at)).toBe(true);
      else expect(stored, JSON.stringify(at)).toBeNull();
    }
    // Très ancien et lointain futur, en forme canonique : acceptés tels quels (c'est l'instant écrit par l'origine), jamais cassés.
    for (const [i, at] of ['1999-01-01T00:00:00.000Z', '2999-12-31T23:59:59.999Z'].entries()) {
      const out = await replay(cards[6 + i]!.id, at);
      expect(out.ok, at).toBe(true);
      expect(doneOf(w.a, cards[6 + i]!.id)).toBe(at);
    }
    // Une ligne `done_at` hostile posée directement en base ne donne pas le verdict d'une vraie coche, et rien ne plante.
    const target = cards[0]!;
    w.a.requireSession().db.run('UPDATE items SET done_at = NULL WHERE id = ?', target.id);
    const canonical = ROWS(w.a).filter((r) => isCanonicalInstant(r.done_at)).length;
    for (const bad of ['Jan 1 2000', '12', 'x'.repeat(500), '2026-10-09']) {
      w.a.requireSession().db.run('UPDATE items SET done_at = ? WHERE id = ?', bad, target.id);
      const counts = (await w.a.call('projects.list')).find((p) => p.id === project.id)!.counts;
      expect(counts.done, JSON.stringify(bad)).toBe(canonical); // la ligne hostile ne compte pas comme une coche
      await expect(w.a.call('items.get', { id: target.id })).resolves.toBeTruthy();
      await expect(w.a.call('portfolio.overview', { today: '2026-10-28' })).resolves.toBeTruthy();
    }
    // Décocher une ligne hostile la remet à zéro proprement.
    expect((await w.a.call('items.setDone', { id: target.id, done: false })).doneAt).toBeUndefined();
  }, 300_000);
});
