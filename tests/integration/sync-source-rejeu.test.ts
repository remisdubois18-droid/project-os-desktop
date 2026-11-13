/**
 * Source du rejeu posée par K (MC34-M-3, règle 1 ; CONTRACTS.md §9.4 point 5) : deux postes et un point réels, en
 * processus. Un module témoin (gestionnaire `items.create` du noyau enveloppé, comportement inchangé) note ce qu'il voit :
 * - à l'origine : hors rejeu, source `null` ;
 * - au point : rejeu de source `'point'` (contrôles de l'origine refaits au point) ;
 * - sur le poste qui reçoit : rejeu de source `'received'` (« le point fait foi ») ;
 * - un refus au rejeu reçu n'est jamais ignoré : consigné `failed`, compté au bilan, présenté au journal du poste
 *   (divergence visible avec le point), et jamais renvoyé au point.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { SyncService } from '../../src/backend/modules/sync/service';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { PosError } from '../../src/core/contracts/errors';
import { OPERATION_STATE_BATCH_MAX } from '../../src/core/contracts/api/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const REFUSED_HERE = 'Refusée au rejeu reçu (témoin)';
let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  env.cleanup();
});

interface Seen {
  where: string;
  title: string;
  replayed: boolean;
  source: string | null;
}
const seen: Seen[] = [];

/** Modules réels ; `items.create` enveloppé : note la source vue, puis appelle le gestionnaire réel (sauf refus témoin). */
function witnessModules(where: string): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.id === 'core' && m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            const h = m.createHandlers!(ctx) as Record<string, (...a: unknown[]) => unknown>;
            const real = h['items.create']!;
            return {
              ...h,
              'items.create': (p: { title: string }, ...rest: unknown[]) => {
                const info = ctx.requireSession().callInfo();
                if (info.depth === 0) seen.push({ where, title: p.title, replayed: info.replayed, source: info.replaySource });
                // Refus témoin d'un module, au rejeu reçu seulement (le point l'a accepté).
                if (where === 'B' && info.replaySource === 'received' && p.title === 'À refuser sur B') throw new PosError('CONFLICT', REFUSED_HERE);
                return real(p, ...rest);
              },
            };
          },
        }
      : m,
  );
}

function app(name: string, where: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: witnessModules(where),
  });
}

async function world() {
  env = testEnv();
  seen.length = 0;
  const a = app('Camille', 'A');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point', 'point');
  await openPointWorkspace(p, join(env.root, 'point'), archive);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(env.root, 'point')) });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const token = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token });
  await a.call('sync.register');
  const b = app('Second-poste', 'B');
  await b.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: camille.id });
  seen.length = 0;
  return { a, b, p, alpha };
}

describe('MC34-M-3 : source du rejeu posée au point et sur le poste qui reçoit', () => {
  it('origine `null`, point `point`, poste qui reçoit `received` ; écriture identique partout', async () => {
    const w = await world();
    const item = await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Préparer le comité' });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await w.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    expect(seen).toEqual([
      { where: 'A', title: 'Préparer le comité', replayed: false, source: null },
      { where: 'point', title: 'Préparer le comité', replayed: true, source: 'point' },
      { where: 'B', title: 'Préparer le comité', replayed: true, source: 'received' },
    ]);
    expect(await w.b.call('items.get', { id: item.id })).toMatchObject({ title: 'Préparer le comité' });
    expect(w.p.requireSession().db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', item.id)).toEqual({ title: 'Préparer le comité' });
    // CH-99 : le compte auteur est porté par identifiant à l'écriture du journal de réception — ligne « own »
    // sur l'émetteur (compte de l'opération locale), ligne « applied » sur le récepteur (compte de l'opération).
    const camille = (await w.a.call('access.status')).currentAccount!;
    expect(
      w.a.requireSession().db.all<{ account_id: string; outcome: string }>('SELECT account_id, outcome FROM sync_received'),
    ).toEqual([{ account_id: camille.id, outcome: 'own' }]);
    expect(
      w.b.requireSession().db.get<{ account_id: string; outcome: string }>(`SELECT account_id, outcome FROM sync_received WHERE outcome = 'applied'`),
    ).toEqual({ account_id: camille.id, outcome: 'applied' });
  });

  it('refus au rejeu reçu : consigné, compté, présenté au journal (divergence visible), jamais renvoyé', async () => {
    const w = await world();
    const item = await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'À refuser sur B' });
    await w.a.call('sync.syncNow');
    const run = await w.b.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, received: 0, receivedFailed: 1, sent: 0 });
    expect(run.message).toMatch(/1 reçue(?:s|\(s\))? non appliquée(?:s|\(s\))? ici/);
    // Le point l'a acceptée ; la ligne manque sur B : présentée au journal du poste, avec le motif.
    expect(w.p.requireSession().db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', item.id)).toEqual({ title: 'À refuser sur B' });
    expect(w.b.requireSession().db.get('SELECT 1 AS x FROM items WHERE id = ?', item.id)).toBeUndefined();
    const journal = await w.b.call('sync.journal');
    const camille = (await w.a.call('access.status')).currentAccount!;
    expect(journal.received.failed).toEqual([
      expect.objectContaining({ method: 'items.create', accountName: 'Camille', accountId: camille.id, error: expect.objectContaining({ message: REFUSED_HERE }) }),
    ]);
    // CH-99 : la ligne « failed » porte l'identifiant du compte auteur, pas seulement son nom.
    expect(
      w.b.requireSession().db.get<{ account_id: string }>(`SELECT account_id FROM sync_received WHERE outcome = 'failed'`),
    ).toEqual({ account_id: camille.id });
    // Jamais renvoyée au point (ni dans la file du poste) ; une synchronisation suivante ne la rejoue pas en silence.
    expect(w.b.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')).toEqual({ n: 0 });
    expect(await w.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, received: 0, receivedFailed: 0 });
    expect((await w.b.call('sync.journal')).received.failed).toHaveLength(1);
    expect(seen.filter((x) => x.where === 'B').map((x) => x.source)).toEqual(['received']);
  });

  it('MC35-KR-3 : réalignement « comme le point » réservé aux objets du noyau (aucun rejeu pour une autre méthode)', async () => {
    const w = await world();
    const svc = w.b.requireSession().service<SyncService>('sync', () => {
      throw new Error('service sync absent');
    });
    const before = seen.length;
    expect(await svc.realignAsPoint('recordingShares.stop', { shareId: 'x' }, 'x')).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', message: 'Réalignement réservé aux objets du noyau.' } });
    expect(seen.length).toBe(before);
  });

  it('MC36-M-2 : `sync.operationState` rend l’état d’une opération locale et le dernier refus du point', async () => {
    const w = await world();
    const item = await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Base' });
    await w.a.call('sync.syncNow');
    await w.b.call('sync.syncNow');
    await w.a.call('items.update', { id: item.id, rev: (await w.a.call('items.get', { id: item.id })).rev, title: 'Titre de A' });
    await w.b.call('items.update', { id: item.id, rev: (await w.b.call('items.get', { id: item.id })).rev, title: 'Titre de B' });
    const opOf = (x: BackendApp) => x.requireSession().db.get<{ id: string }>("SELECT id FROM sync_ops WHERE method = 'items.update' ORDER BY local_seq DESC LIMIT 1")!.id;
    const [opA, opB] = [opOf(w.a), opOf(w.b)];
    expect(await w.b.call('sync.operationState', { id: opB })).toEqual({ id: opB, state: 'pending', refusal: null });
    await w.a.call('sync.syncNow');
    await w.b.call('sync.syncNow');
    expect(await w.a.call('sync.operationState', { id: opA })).toEqual({ id: opA, state: 'applied', refusal: null });
    // Dernier refus : celui que le point a rendu, tel que le journal de ce poste le présente.
    const refusal = (await w.b.call('sync.journal')).entries.find((e) => e.id === opB)!.error!;
    expect(refusal.message).not.toBe('Refusée par le point.');
    expect(await w.b.call('sync.operationState', { id: opB })).toEqual({ id: opB, state: 'refused', refusal: { code: refusal.code, message: refusal.message } });
    // Opération reçue du point (jamais locale ici) : inconnue.
    expect(await w.b.call('sync.operationState', { id: opA })).toEqual({ id: opA, state: 'unknown', refusal: null });
    // MC38-M-2 : lecture par identifiant créé (l'opération locale qui a créé l'entité).
    const created = await w.b.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Créée sur B' });
    const opCreate = w.b.requireSession().db.get<{ id: string }>("SELECT id FROM sync_ops WHERE method = 'items.create' ORDER BY local_seq DESC LIMIT 1")!.id;
    expect(await w.b.call('sync.operationState', { createdId: created.id })).toEqual({ id: opCreate, state: 'pending', refusal: null });
    expect(await w.a.call('sync.operationState', { createdId: created.id })).toEqual({ id: created.id, state: 'unknown', refusal: null });
    expect(await w.a.call('sync.operationState', { createdId: item.id })).toMatchObject({ state: 'applied' });
    // MC43-M-1 (3), MC44-K-3 : lecture groupée, méthode distincte `sync.operationStates` ; même règle par identifiant ;
    // refus relu ; identifiant inconnu ; doublons admis ; `constructor` répondu comme un autre (MC44-K-2).
    const second = await w.b.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Refusée' });
    const opSecond = w.b.requireSession().db.get<{ id: string }>("SELECT id FROM sync_ops WHERE method = 'items.create' ORDER BY local_seq DESC LIMIT 1")!.id;
    w.b.requireSession().db.run("UPDATE sync_ops SET state = 'refused', error = ? WHERE id = ?", JSON.stringify({ code: 'FORBIDDEN', message: 'Refus d’essai.' }), opSecond);
    // MC44-K-1 : sonde des lectures de `sync_ops` pendant l'appel groupé : une seule requête pour toute la liste.
    const db = w.b.requireSession().db as unknown as Record<'all' | 'get', (sql: string, ...a: unknown[]) => unknown>;
    const reads: string[] = [];
    const original = { all: db.all, get: db.get };
    for (const k of ['all', 'get'] as const) {
      db[k] = function (this: unknown, sql: string, ...a: unknown[]) {
        if (/\bsync_ops\b/.test(sql)) reads.push(k);
        return original[k].call(this, sql, ...a);
      };
    }
    let batch;
    try {
      batch = await w.b.call('sync.operationStates', { createdIds: [created.id, second.id, item.id, 'inconnu', 'constructor', created.id] });
    } finally {
      db.all = original.all;
      db.get = original.get;
    }
    expect(reads).toEqual(['all']);
    expect(Object.getPrototypeOf(batch.byCreatedId)).toBeNull();
    expect({ ...batch.byCreatedId }).toEqual({
      [created.id]: { id: opCreate, state: 'pending', refusal: null },
      [second.id]: { id: opSecond, state: 'refused', refusal: { code: 'FORBIDDEN', message: 'Refus d’essai.' } },
      [item.id]: await w.b.call('sync.operationState', { createdId: item.id }),
      inconnu: { id: 'inconnu', state: 'unknown', refusal: null },
      constructor: { id: 'constructor', state: 'unknown', refusal: null },
    });
    expect({ ...(await w.a.call('sync.operationStates', { createdIds: [item.id] })).byCreatedId }).toEqual({ [item.id]: await w.a.call('sync.operationState', { createdId: item.id }) });
    // Deux opérations locales ont créé le même identifiant : la plus récente, comme `{ createdId }`.
    w.b.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, account_id, account_name, at, state, updated_at) VALUES ('op-recente', 'items.create', '{}', ?, 'c', 'Camille', '2026-10-04T00:00:00Z', 'local', '2026-10-04T00:00:00Z')`,
      JSON.stringify([created.id]),
    );
    expect(await w.b.call('sync.operationState', { createdId: created.id })).toEqual({ id: 'op-recente', state: 'local', refusal: null });
    expect({ ...(await w.b.call('sync.operationStates', { createdIds: [created.id] })).byCreatedId }).toEqual({ [created.id]: { id: 'op-recente', state: 'local', refusal: null } });
    // Bornes : liste vide, au-delà de la borne : refusées ; `sync.operationState` n'a plus que ses deux formes.
    await expect(w.b.call('sync.operationStates', { createdIds: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.b.call('sync.operationStates', { createdIds: Array.from({ length: OPERATION_STATE_BATCH_MAX + 1 }, (_, i) => `x${i}`) })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.b.call('sync.operationState', { createdIds: [created.id] } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
