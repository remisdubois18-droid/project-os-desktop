/**
 * Tranche T1c de la fiche `sync-documents` — dossier de récupération (D-SD-9 A) : écritures renvoyables d'un projet
 * gardé (`old-node`), sortie d'équipe et restaurations.
 *
 * Chaîne réelle : deux applications backend, un point réel (`PointAuthority` + serveur HTTP en boucle locale), modules
 * réels. Poste A (Camille, administratrice) ; poste B (Bob : écriture sur Alpha et sur Beta, attribution de Beta
 * retirable). Une « restauration comme copie » est faite comme `sync-relance-lk3.test.ts` : copie du dossier de B
 * pendant qu'une écriture y attend (le dossier copié la garde « ancien nœud »), puis inscription de la copie.
 *
 * Essais de la fiche couverts ici : (5), (9), (16f), (16g), (16h), (16i) ; reprise après relecture : (16h bis), (16j).
 */
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { SyncOperation } from '../../src/core/sync/operations';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, initialHlc } from '../../src/core/sync/hlc';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { simpleMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;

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

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

async function chain() {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  const wsA = join(root, 'espaces', 'A');
  await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: { ...withRecommendedFinance(simpleMethod), key: 'exemple.renvoi', version: '1.0.0', name: 'Méthode — essai du renvoi' } });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.renvoi' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.renvoi' })).id;
  const itemA = (await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Objet Alpha' })).id;
  await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Objet Beta' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const rw = await a.call('access.createRole', { name: 'Écriture', permissions: [...RW] });
  await a.call('access.assign', { accountId: bob.id, roleId: rw.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: bob.id, roleId: rw.id, scope: { kind: 'project', projectId: beta } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Bob');
  const wsB = join(root, 'espaces', 'B');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token, directory: wsB });
  await b.call('access.selectAccount', { accountId: bob.id });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
  return { root, url, a, b, wsB, p, alpha, beta, itemA, bob, camille, rw, assignBeta };
}
type Chain = Awaited<ReturnType<typeof chain>>;

const db = (x: BackendApp) => x.requireSession().db;
const titleOf = (x: BackendApp, id: string) => db(x).get<{ title: string }>('SELECT title FROM items WHERE id = ?', id)?.title;
const opRow = (x: BackendApp, id: string) =>
  db(x).get<{ state: string; reason: string | null; effect_absent: number; node: string }>('SELECT state, reason, effect_absent, node FROM sync_ops WHERE id = ?', id)!;
const entryOf = (x: BackendApp, opId: string) =>
  db(x).get<{ id: string; kind: string; reason: string | null; payload: string | null; outcome: string | null; erased_at: string | null; file_path: string | null }>(
    `SELECT * FROM sync_recovery_items WHERE origin_operation_id = ? AND kind = 'operation'`,
    opId,
  );

/** Écriture de B sur l'objet d'Alpha (projet gardé), en attente ; rend son identifiant et sa forme d'envoi. */
async function writeOnAlpha(s: Chain, title: string): Promise<{ id: string; op: SyncOperation }> {
  const rev = db(s.b).get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', s.itemA)!.rev;
  await s.b.call('items.update', { id: s.itemA, rev, title });
  const r = db(s.b).get<Record<string, string>>(`SELECT * FROM sync_ops WHERE method = 'items.update' ORDER BY local_seq DESC LIMIT 1`)!;
  const op: SyncOperation = {
    id: r.id!,
    method: r.method!,
    params: JSON.parse(r.params!),
    createdIds: JSON.parse(r.created_ids!),
    baseRevs: JSON.parse(r.base_revs!),
    accountId: r.account_id!,
    accountName: r.account_name!,
    hlc: r.hlc!,
    at: r.at!,
    node: r.node!,
    ...(r.changes ? { changes: JSON.parse(r.changes) } : {}),
  };
  return { id: r.id!, op };
}

/**
 * Copie du dossier de B pendant que l'écriture y attend, puis (`sendFromOriginal`) le dossier d'origine l'envoie ; la
 * copie est ouverte, inscrite sous un nouveau jeton de Bob, et l'écriture y est « ancien nœud ».
 */
async function restoreAsCopy(s: Chain, opts: { sendFromOriginal?: boolean } = {}): Promise<string> {
  await s.b.call('workspace.close');
  const copy = join(s.root, 'espaces', 'B-copie');
  cpSync(s.wsB, copy, { recursive: true });
  if (opts.sendFromOriginal) {
    await s.b.call('workspace.open', { directory: s.wsB });
    await s.b.call('access.selectAccount', { accountId: s.bob.id });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('workspace.close');
  }
  await s.b.call('workspace.open', { directory: copy });
  await s.b.call('access.selectAccount', { accountId: s.bob.id });
  await s.b.call('sync.setToken', { token: (await s.a.call('sync.issueAccountToken', { accountId: s.bob.id, bootstrapToken: BOOT })).token });
  await s.b.call('sync.register');
  return copy;
}

/** Retrait de Beta à Bob au point, puis synchronisation de B : réalignement. */
async function loseBetaAndRealign(s: Chain): Promise<void> {
  await s.a.call('access.unassign', { id: s.assignBeta.id });
  expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
}

describe('T1c — écritures renvoyables d’un projet gardé (16f à 16i)', () => {
  it('(16f) restauration comme copie, écriture jamais envoyée : jamais rejouée au réalignement, effet absent, marque et entrée ; renvoi accepté : effet appliqué au tirage, entrée « retenue », trois espaces identiques', async () => {
    const s = await chain();
    const { id } = await writeOnAlpha(s, 'Saisie de la copie');
    await restoreAsCopy(s);
    expect(opRow(s.b, id)).toMatchObject({ state: 'local', reason: 'old-node' });
    await loseBetaAndRealign(s);
    // Jamais rejouée au réalignement : l'effet est absent (valeur du point), la marque posée, la raison gardée.
    expect(titleOf(s.b, s.itemA)).toBe('Objet Alpha');
    expect(opRow(s.b, id)).toMatchObject({ state: 'local', reason: 'old-node', effect_absent: 1 });
    const entry = entryOf(s.b, id)!;
    expect(entry).toMatchObject({ reason: 'effect-absent', outcome: null });
    expect(JSON.parse(entry.payload!).values).toEqual({ title: 'Saisie de la copie' });
    expect((await s.b.call('sync.recoveryOpen', { id: entry.id })).text).toContain('« Renvoyer »');
    // Renvoi explicite : le point l'accepte et la sert au tirage ; rejouée ici malgré sa ligne au journal.
    const resent = await s.b.call('sync.syncNow', { resend: [id] });
    expect(resent).toMatchObject({ ok: true, sent: 1, refused: 0, receivedFailed: 0 });
    expect(opRow(s.b, id)).toMatchObject({ state: 'applied', effect_absent: 0 });
    expect(entryOf(s.b, id)).toMatchObject({ outcome: 'retained', erased_at: null });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect([s.a, s.b, s.p].map((x) => titleOf(x, s.itemA))).toEqual(['Saisie de la copie', 'Saisie de la copie', 'Saisie de la copie']);
  });

  it('(16g) le dossier d’origine a déjà envoyé l’écriture, puis l’équipe a écrit plus récent : la copie garde la valeur de l’équipe, aucun CONFLICT ; renvoi : doublon déjà servi, rien appliqué, « retenue ailleurs »', async () => {
    const s = await chain();
    const { id } = await writeOnAlpha(s, 'Saisie envoyée par l’origine');
    await restoreAsCopy(s, { sendFromOriginal: true });
    // L'équipe écrit une valeur plus récente sur la même clé.
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(titleOf(s.a, s.itemA)).toBe('Saisie envoyée par l’origine');
    await s.a.call('items.update', { id: s.itemA, rev: db(s.a).get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', s.itemA)!.rev, title: 'Plus récente de l’équipe' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    await loseBetaAndRealign(s);
    // La valeur de l'équipe est sur la copie (rouge si la copie rejouait l'écriture et l'écrasait).
    expect(titleOf(s.b, s.itemA)).toBe('Plus récente de l’équipe');
    expect(opRow(s.b, id)).toMatchObject({ state: 'local', reason: 'old-node', effect_absent: 1 });
    expect(entryOf(s.b, id)).toMatchObject({ reason: 'effect-absent' });
    // Écriture de même genre avec contrôle de révision : aucun CONFLICT sur la copie (révision de l'état servi).
    const rev = db(s.b).get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', s.itemA)!.rev;
    await expect(s.b.call('items.update', { id: s.itemA, rev, fields: { priorite: 'haute' } })).resolves.toBeTruthy();
    // Renvoi : doublon d'origine appliquée, déjà dans l'état servi → rien n'est appliqué, marque levée, « retenue ailleurs ».
    const resent = await s.b.call('sync.syncNow', { resend: [id] });
    expect(resent).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
    expect(opRow(s.b, id)).toMatchObject({ state: 'applied', effect_absent: 0 });
    expect(entryOf(s.b, id)).toMatchObject({ outcome: 'retained-elsewhere', erased_at: null });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect([s.a, s.b, s.p].map((x) => titleOf(x, s.itemA))).toEqual(['Plus récente de l’équipe', 'Plus récente de l’équipe', 'Plus récente de l’équipe']);
    expect(new Set([s.a, s.b, s.p].map((x) => JSON.stringify(JSON.parse(db(x).get<{ fields: string }>('SELECT fields FROM items WHERE id = ?', s.itemA)!.fields).priorite)))).toEqual(new Set(['"haute"']));
  });

  it('(16h) le dossier d’origine envoie l’écriture après l’état servi de la copie : rejouée sur la copie au tirage malgré sa ligne au journal, marque levée, trois espaces identiques', async () => {
    const s = await chain();
    const { id, op } = await writeOnAlpha(s, 'Envoyée plus tard par l’origine');
    const originalNode = op.node;
    await restoreAsCopy(s);
    await loseBetaAndRealign(s);
    expect(titleOf(s.b, s.itemA)).toBe('Objet Alpha');
    expect(opRow(s.b, id)).toMatchObject({ effect_absent: 1 });
    // Le dossier d'origine (son nœud, toujours attribué à Bob au point) envoie l'écriture après l'état servi de la copie.
    const pushed = await authority!.push({ accountId: s.bob.id, accountName: 'Bob', active: true }, { node: originalNode, ops: [op] });
    expect(pushed.results[0]).toMatchObject({ id, status: 'applied' });
    // Tirage de la copie : l'opération (d'un autre nœud, même identifiant) est rejouée malgré sa ligne au journal.
    const pulled = await s.b.call('sync.syncNow');
    expect(pulled).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(pulled.received).toBeGreaterThanOrEqual(1);
    expect(titleOf(s.b, s.itemA)).toBe('Envoyée plus tard par l’origine');
    expect(opRow(s.b, id)).toMatchObject({ effect_absent: 0 });
    expect(entryOf(s.b, id)).toMatchObject({ outcome: 'retained' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect([s.a, s.b, s.p].map((x) => titleOf(x, s.itemA))).toEqual(['Envoyée plus tard par l’origine', 'Envoyée plus tard par l’origine', 'Envoyée plus tard par l’origine']);
  });

  it('(16i) rejeu raté au tirage : marque gardée, réception consignée en échec avec son motif et comptée « non appliquée », entrée « rejeu raté » ; rien n’est retiré', async () => {
    const s = await chain();
    const { id } = await writeOnAlpha(s, 'Rejeu qui échouera');
    await restoreAsCopy(s);
    await loseBetaAndRealign(s);
    // Module témoin : sur la copie, toute écriture de l'objet d'Alpha échoue (déclencheur SQLite), donc le rejeu aussi.
    db(s.b).exec(`CREATE TRIGGER temoin_rejeu_rate BEFORE UPDATE ON items WHEN NEW.id = '${s.itemA}' BEGIN SELECT RAISE(ABORT, 'rejeu refusé par le module témoin'); END;`);
    const resent = await s.b.call('sync.syncNow', { resend: [id] });
    expect(resent).toMatchObject({ ok: true, sent: 1 });
    // Compté « reçue non appliquée », jamais « reçue » (rouge si `row || r.ok`).
    expect(resent.receivedFailed).toBe(1);
    expect(resent.message).toMatch(/non appliquée/);
    expect(opRow(s.b, id)).toMatchObject({ effect_absent: 1 });
    const received = db(s.b).get<{ outcome: string; error: string | null }>('SELECT outcome, error FROM sync_received WHERE id = ?', id)!;
    expect(received.outcome).toBe('failed');
    // Motif consigné : l'erreur du rejeu telle que l'API la rend (erreur interne masquée, jamais le texte brut).
    expect(JSON.parse(received.error!)).toMatchObject({ code: 'INTERNAL', message: expect.any(String) });
    const entry = entryOf(s.b, id)!;
    expect(entry).toMatchObject({ outcome: 'replay-failed', erased_at: null });
    expect(JSON.parse(entry.payload!)).toMatchObject({ values: { title: 'Rejeu qui échouera' }, outcomeMessage: JSON.parse(received.error!).message });
    expect(titleOf(s.b, s.itemA)).toBe('Objet Alpha');
    // Le tirage suivant ne la sert plus : l'effet reste absent, comme le dit l'entrée.
    db(s.b).exec('DROP TRIGGER temoin_rejeu_rate');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(titleOf(s.b, s.itemA)).toBe('Objet Alpha');
    expect(entryOf(s.b, id)).toMatchObject({ outcome: 'replay-failed' });
  });

  it('(16f bis) renvoyée mais pas encore envoyée (auteur qui n’est pas le titulaire du jeton), puis nouveau réalignement : jamais rejouée par la réapplication, la valeur plus récente de l’équipe reste', async () => {
    const s = await chain();
    const capacity = (x: BackendApp) => db(x).get<{ capacity: number }>(`SELECT capacity FROM finance_capacities WHERE project_id = ? AND resource = 'Claire'`, s.alpha)?.capacity;
    // Écriture « ancien nœud » de Camille sur ce poste (copie restaurée), sans contrôle de révision (capacité d'Alpha).
    const id = newId();
    db(s.b).run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, updated_at) VALUES (?, 'finance.setCapacity', ?, '[]', '{}', ?, 'Camille', ?, ?, 'noeud-ancien', 'local', 'old-node', 1, ?)`,
      id,
      JSON.stringify({ projectId: s.alpha, resource: 'Claire', capacity: 2 }),
      s.camille.id,
      new Date().toISOString(),
      formatHlc(initialHlc('noeud-ancien')),
      new Date().toISOString(),
    );
    await loseBetaAndRealign(s);
    expect(opRow(s.b, id)).toMatchObject({ state: 'local', reason: 'old-node', effect_absent: 1 });
    // L'équipe écrit plus récent ; B le reçoit.
    await s.a.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 5 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(capacity(s.b)).toBe(5);
    // Renvoi demandé : remise « à envoyer », mais jamais envoyée par ce poste (Camille n'est pas la titulaire du jeton).
    expect(await s.b.call('sync.syncNow', { resend: [id] })).toMatchObject({ ok: true, sent: 0 });
    expect(opRow(s.b, id)).toMatchObject({ state: 'pending', effect_absent: 1 });
    // Nouveau réalignement (Gamma, servi avant d'être attribué à Bob) : la réapplication saute l'écriture marquée (rouge si
    // elle la rejouait : la capacité 2 écraserait sur ce poste la valeur 5 de l'équipe).
    const gamma = (await s.a.call('projects.create', { name: 'Gamma', methodKey: 'exemple.renvoi' })).id;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    await s.a.call('access.assign', { accountId: s.bob.id, roleId: s.rw.id, scope: { kind: 'project', projectId: gamma } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    expect(capacity(s.b)).toBe(5);
    expect(opRow(s.b, id)).toMatchObject({ state: 'pending', effect_absent: 1 });
    expect(entryOf(s.b, id)).toMatchObject({ reason: 'effect-absent', outcome: null });
    expect([s.a, s.p].map(capacity)).toEqual([5, 5]);
  });
  it('(16h bis) l’origine envoie après l’état servi de la copie, puis la copie renvoie avant de tirer : doublon dont le numéro dépasse le dernier tiré — marque gardée au renvoi, effet appliqué au tirage, « retenue ailleurs » (mineur 1 de la relecture)', async () => {
    const s = await chain();
    const { id, op } = await writeOnAlpha(s, 'Envoyée par l’origine après la copie');
    await restoreAsCopy(s);
    await loseBetaAndRealign(s);
    expect(opRow(s.b, id)).toMatchObject({ effect_absent: 1 });
    const lastSeq = Number(db(s.b).get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'last_seq'`)!.value);
    const pushed = await authority!.push({ accountId: s.bob.id, accountName: 'Bob', active: true }, { node: op.node, ops: [op] });
    expect(pushed.results[0]).toMatchObject({ id, status: 'applied' });
    expect((pushed.results[0] as { seq: number }).seq).toBeGreaterThan(lastSeq);
    // Renvoi : doublon d'origine appliquée, servi après l'état de la copie → la marque reste (rouge si elle était levée
    // sans rejeu : l'effet manquerait durablement), le tirage du même cycle rejoue l'opération.
    const resent = await s.b.call('sync.syncNow', { resend: [id] });
    expect(resent).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
    expect(titleOf(s.b, s.itemA)).toBe('Envoyée par l’origine après la copie');
    expect(opRow(s.b, id)).toMatchObject({ state: 'applied', effect_absent: 0 });
    expect(entryOf(s.b, id)).toMatchObject({ outcome: 'retained-elsewhere', erased_at: null });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect([s.a, s.b, s.p].map((x) => titleOf(x, s.itemA))).toEqual(['Envoyée par l’origine après la copie', 'Envoyée par l’origine après la copie', 'Envoyée par l’origine après la copie']);
  });

  it('(16j) arrêt entre le rejeu et la suite du tirage (mineur 3 de la relecture) : l’écriture marquée n’est jamais rejouée une seconde fois ; marque levée et entrée annotée avec le rejeu', async () => {
    const s = await chain();
    const { id } = await writeOnAlpha(s, 'Rejouée une seule fois');
    await restoreAsCopy(s);
    await loseBetaAndRealign(s);
    expect(opRow(s.b, id)).toMatchObject({ effect_absent: 1 });
    // Arrêt simulé : la première transaction ouverte après que le rejeu a posé l'effet (hors de toute transaction) échoue,
    // comme un arrêt du processus entre la transaction du rejeu et la suite du tirage (`last_seq` non avancé).
    const session = s.b.requireSession();
    const original = session.tx.bind(session);
    let armed = true;
    session.tx = (<T>(fn: () => T): T => {
      if (armed && !session.db.inTransaction && titleOf(s.b, s.itemA) === 'Rejouée une seule fois') {
        armed = false;
        throw new Error('arrêt simulé après le rejeu');
      }
      return original(fn);
    }) as typeof session.tx;
    try {
      await s.b.call('sync.syncNow', { resend: [id] });
    } catch {
      /* arrêt simulé : l'appel peut échouer */
    }
    session.tx = original as typeof session.tx;
    expect(armed).toBe(false);
    // Effet posé ; marque déjà levée et entrée annotée dans la transaction du rejeu (rouge si levées après, à part).
    expect(titleOf(s.b, s.itemA)).toBe('Rejouée une seule fois');
    expect(opRow(s.b, id)).toMatchObject({ effect_absent: 0 });
    expect(entryOf(s.b, id)).toMatchObject({ outcome: 'retained' });
    // Reprise : le point sert de nouveau l'opération (`last_seq` non avancé) ; elle est « connue », jamais rejouée.
    const again = await s.b.call('sync.syncNow');
    expect(again).toMatchObject({ ok: true, received: 0, receivedFailed: 0 });
    expect(entryOf(s.b, id)).toMatchObject({ outcome: 'retained' });
    expect(db(s.b).get<{ outcome: string }>('SELECT outcome FROM sync_received WHERE id = ?', id)!.outcome).not.toBe('failed');
  });
});

describe('T1c — sortie d’équipe et restaurations (5), (9)', () => {
  /** Une entrée au dossier de B (écriture créée sur Beta, Beta perdu), avec un fichier gardé (pièce d'une réunion). */
  async function withEntries(s: Chain): Promise<{ count: number; files: string[] }> {
    await s.b.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Gardée au dossier' });
    await loseBetaAndRealign(s);
    const rows = db(s.b).all<{ id: string; file_path: string | null }>('SELECT id, file_path FROM sync_recovery_items');
    expect(rows.length).toBeGreaterThan(0);
    return { count: rows.length, files: rows.flatMap((r) => (r.file_path ? [r.file_path] : [])) };
  }

  it('(5) sortie d’équipe puis restauration comme copie : le dossier est présent, lignes et fichiers (pièce gardée comprise)', async () => {
    const s = await chain();
    // Pièce d'une réunion de Beta en attente (sorte `contents`, mineur 5 de la relecture : (5) vérifie aussi un fichier).
    const src = join(s.root, 'piece-5.txt');
    writeFileSync(src, 'PIECE GARDEE APRES SORTIE');
    const meeting = (await s.b.call('meetings.schedule', { projectId: s.beta, title: 'Réunion Beta', date: '2026-10-21' })).meeting.id;
    await s.b.call('meetings.addAttachment', { meetingId: meeting, sourcePath: src });
    const before = await withEntries(s);
    const contents = db(s.b).get<{ file_path: string }>(`SELECT file_path FROM sync_recovery_items WHERE kind = 'contents'`)!;
    expect(before.files).toContain(contents.file_path);
    const listed = (await s.b.call('sync.recoveryList')).items.map((i) => i.id).sort();
    expect(listed).toHaveLength(before.count);
    // Sortie d'équipe et sauvegarde : gestes de l'administratrice sur ce poste.
    await s.b.call('access.selectAccount', { accountId: s.camille.id });
    await s.b.call('sync.leave', { confirm: true });
    expect(db(s.b).get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_recovery_items')!.n).toBe(before.count);
    await s.b.call('access.selectAccount', { accountId: s.bob.id });
    expect((await s.b.call('sync.recoveryList')).items.map((i) => i.id).sort()).toEqual(listed);
    await s.b.call('access.selectAccount', { accountId: s.camille.id });
    const archive = join(s.root, 'sauvegarde-b.zip');
    await s.b.call('backup.create', { destination: archive });
    const target = join(s.root, 'espaces', 'B-restauree-copie');
    await s.b.call('backup.restore', { path: archive, directory: target, copy: { name: 'Copie de B' } });
    await s.b.call('workspace.open', { directory: target });
    expect(db(s.b).get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_recovery_items')!.n).toBe(before.count);
    await s.b.call('access.selectAccount', { accountId: s.bob.id });
    expect((await s.b.call('sync.recoveryList')).items.map((i) => i.id).sort()).toEqual(listed);
    for (const f of before.files) expect(existsSync(join(target, ...f.split('/')))).toBe(true);
    expect(readFileSync(join(target, ...contents.file_path.split('/')), 'utf8')).toBe('PIECE GARDEE APRES SORTIE');
  });

  it('(9) sauvegarde puis restauration sur place : le dossier est rendu (lignes et fichiers)', async () => {
    const s = await chain();
    const src = join(s.root, 'piece.txt');
    writeFileSync(src, 'PIECE GARDEE');
    const meeting = (await s.b.call('meetings.schedule', { projectId: s.beta, title: 'Réunion Beta', date: '2026-10-21' })).meeting.id;
    await s.b.call('meetings.addAttachment', { meetingId: meeting, sourcePath: src });
    const before = await withEntries(s);
    const contents = db(s.b).get<{ file_path: string }>(`SELECT file_path FROM sync_recovery_items WHERE kind = 'contents'`)!;
    expect(readFileSync(join(s.b.requireSession().info.directory, ...contents.file_path.split('/')), 'utf8')).toBe('PIECE GARDEE');
    const rows = db(s.b).all('SELECT * FROM sync_recovery_items ORDER BY id');
    await s.b.call('access.selectAccount', { accountId: s.camille.id });
    const archive = join(s.root, 'sauvegarde-b.zip');
    await s.b.call('backup.create', { destination: archive });
    const target = join(s.root, 'espaces', 'B-restauree');
    await s.b.call('backup.restore', { path: archive, directory: target });
    await s.b.call('workspace.open', { directory: target });
    expect(db(s.b).all('SELECT * FROM sync_recovery_items ORDER BY id')).toEqual(rows);
    for (const f of before.files) expect(existsSync(join(target, ...f.split('/')))).toBe(true);
    expect(readFileSync(join(target, ...contents.file_path.split('/')), 'utf8')).toBe('PIECE GARDEE');
  });
});
