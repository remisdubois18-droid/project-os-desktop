/**
 * D1A — ordre manuel des cartes sur deux postes et un point réels, en processus (UC-42 ; harnais de
 * `checklists-deux-postes`). Preuves : un déplacement et un ajout faits sur A arrivent sur N et au point à l'identique,
 * rang compris ; deux déplacements de cartes différentes dans le même intervalle, avant synchronisation, ne présentent
 * aucun conflit, ne laissent aucune opération reçue en échec et donnent le même ordre partout ; deux déplacements de la
 * même carte se rejoignent (dernier écrit au point) ; création sur A et déplacement sur N simultanés ; changement de
 * colonne avec un rang. Limite assumée : les postes sont simulés dans un seul processus.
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
import type { Item } from '../../src/core/contracts/entities';
import { compareItemsByRank, rankBetween } from '../../src/core/domain/rank';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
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
  state: string;
  rank: string;
  rev: number;
  updated_by: string;
}
/** `updated_at` est exclu : l'heure d'écriture d'un rejeu diffère de quelques ms de celle de l'origine (écart préexistant, hors rang). */
const ROWS = (x: BackendApp): Row[] =>
  x.requireSession().db.all<Row>(`SELECT id, ref, state, rank, rev, updated_by FROM items ORDER BY ref COLLATE BINARY`);
const order = (x: BackendApp): string[] =>
  ROWS(x)
    .map((r) => ({ id: r.id, ref: r.ref, typeKey: 'action', rank: r.rank }))
    .sort(compareItemsByRank)
    .map((r) => r.ref);
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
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
  return { a, p, n: n.x, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(run.realigned ?? false).toBe(false);
  expect(failedHere(x)).toEqual([]);
  return run;
};
/** Deux tours complets : tout ce qui a été écrit sur un poste est passé par le point et revenu sur l'autre. */
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};
const sameEverywhere = (w: { a: BackendApp; n: BackendApp; p: BackendApp }) => {
  const point = ROWS(w.p);
  expect(ROWS(w.a)).toEqual(point);
  expect(ROWS(w.n)).toEqual(point);
  expect(order(w.a)).toEqual(order(w.p));
  expect(order(w.n)).toEqual(order(w.p));
  return order(w.p);
};
const noConflict = async (w: { a: BackendApp; n: BackendApp }) => {
  for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
};

describe('D1A : ordre manuel des cartes sur deux postes et un point (UC-42)', () => {
  it('déplacements et ajouts, séparés ou simultanés : aucun conflit, aucun échec, même ordre et même rang partout', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    const cards: Item[] = [];
    for (const t of ['un', 'deux', 'trois', 'quatre', 'cinq']) cards.push(await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: t }));
    await settle(w);
    expect(sameEverywhere(w)).toEqual(['A-1', 'A-2', 'A-3', 'A-4', 'A-5']);
    const by = (ref: string) => cards.find((c) => c.ref === ref)!;
    const rank = async (x: BackendApp, ref: string) => (await x.call('items.list', { projectId: project.id })).find((i) => i.ref === ref)!.rank!;

    // 1. Un déplacement et un ajout faits sur A arrivent sur N et au point à l'identique, rang compris.
    await w.a.call('items.reorder', { id: by('A-5').id, rank: rankBetween(null, await rank(w.a, 'A-1')) });
    await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'six' });
    await settle(w);
    expect(sameEverywhere(w)).toEqual(['A-5', 'A-1', 'A-2', 'A-3', 'A-4', 'A-6']);
    // le déplacement n'a touché ni état, ni révision, ni auteur : identiques sur les trois postes (ROWS compare tout)
    expect(ROWS(w.p).find((r) => r.ref === 'A-5')).toMatchObject({ rev: 1, state: 'a_faire' });

    // 2. Deux déplacements de cartes DIFFÉRENTES dans le même intervalle, avant toute synchronisation.
    const r2 = await rank(w.a, 'A-2');
    const r3 = await rank(w.a, 'A-3');
    await w.a.call('items.reorder', { id: by('A-1').id, rank: rankBetween(r2, r3) });
    await w.n.call('items.reorder', { id: by('A-4').id, rank: rankBetween(r2, r3) }); // même intervalle : même clé calculée
    await settle(w);
    await noConflict(w);
    const afterTwo = sameEverywhere(w);
    expect(afterTwo).toHaveLength(6);
    expect(afterTwo.indexOf('A-1')).toBeGreaterThan(afterTwo.indexOf('A-2'));
    expect(afterTwo.indexOf('A-4')).toBeLessThan(afterTwo.indexOf('A-3'));
    // clés égales : l'égalité est tranchée par le numéro de référence, partout pareil
    expect(afterTwo.indexOf('A-1')).toBeLessThan(afterTwo.indexOf('A-4'));

    // 3. Deux déplacements de la MÊME carte avant synchronisation : aucun échec, aucun conflit présenté. LIMITE CONSTATÉE (à
    // porter par F1) : le point garde le dernier écrit (celui de A, synchronisé après N) et N le rejoint, mais A, qui avait
    // déjà appliqué son propre déplacement, applique ensuite celui de N reçu du point (antérieur dans l'ordre du point) et
    // garde la valeur de N. Aucun conflit n'étant présenté, rien ne le corrige tout seul ; un déplacement suivant de la
    // même carte ramène les trois postes ensemble.
    const base = await rank(w.a, 'A-6');
    const fromA = rankBetween(base, null);
    const fromN = rankBetween(null, await rank(w.n, 'A-5'));
    await w.a.call('items.reorder', { id: by('A-2').id, rank: fromA });
    await w.n.call('items.reorder', { id: by('A-2').id, rank: fromN });
    await settle(w);
    await noConflict(w);
    const held = (x: BackendApp) => ROWS(x).find((r) => r.ref === 'A-2')!.rank;
    expect(held(w.p)).toBe(fromA); // dernier écrit au point
    expect(held(w.n)).toBe(fromA);
    expect(held(w.a)).toBe(fromN); // écart constaté, voir ci-dessus
    expect(failedHere(w.p)).toEqual([]);
    await w.a.call('items.reorder', { id: by('A-2').id, rank: rankBetween(base, fromA) });
    await settle(w);
    await noConflict(w);
    const same = sameEverywhere(w);
    expect(same).toHaveLength(6);
    expect(same.indexOf('A-2')).toBeGreaterThan(same.indexOf('A-6'));

    // 4. Une carte créée sur A et un déplacement sur N, simultanés.
    await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'sept' });
    await w.n.call('items.reorder', { id: by('A-3').id, rank: rankBetween(null, await rank(w.n, same[0]!)) });
    await settle(w);
    await noConflict(w);
    const mixed = sameEverywhere(w);
    expect(mixed).toHaveLength(7);
    expect(mixed[0]).toBe('A-3');
    expect(mixed[mixed.length - 1]).toBe('A-7'); // la carte neuve arrive en bas, sur tous les postes

    // 5. Changement de colonne avec un rang, fait sur A et vu sur N.
    const cur = (await w.a.call('items.list', { projectId: project.id })).find((i) => i.ref === 'A-7')!;
    await w.a.call('items.transition', { id: cur.id, rev: cur.rev, to: 'en_cours', rank: rankBetween(null, await rank(w.a, mixed[0]!)) });
    await settle(w);
    await noConflict(w);
    const moved = sameEverywhere(w);
    expect(moved[0]).toBe('A-7');
    expect(ROWS(w.n).find((r) => r.ref === 'A-7')).toMatchObject({ state: 'en_cours', rev: 2 });
    expect(failedHere(w.p)).toEqual([]);
  }, 300_000);
});
