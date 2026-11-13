/**
 * Relance de la mission 3 de K (revue `2026-09-29-moment-C-mission3-K.md`, LIV-20260929-1305-K) : sécurité du point
 * (M3-K-3 compte désactivé, M3-K-4 nom imposé, M3-K-11 nœud, horodatage, heure), références créées en parallèle
 * (M3-K-1), journal du point dans la transaction du rejeu (M3-K-2), coffre illisible (M3-K-5), écritures d'un poste non
 * inscrit et concordance d'origine (M3-K-6), renvoi explicite (M3-K-7), `sync.join` (M3-K-9), lots (M3-K-17), gardes
 * (M3-K-8 : K5, K8, K9, K10, K12, K13, K14, K15, K16, K19, K20).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { PosError } from '../../src/core/contracts/errors';
import { newId } from '../../src/core/domain/ids';
import { formatHlc } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let root: string;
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

class FlakySecrets extends MemorySecretStore {
  unreadable = false;
  override get(key: string): string | null {
    if (this.unreadable) throw new PosError('INTERNAL', 'Secret illisible sur ce poste : saisissez-le de nouveau.');
    return super.get(key);
  }
}

function app(name: string, secrets?: MemorySecretStore): BackendApp {
  // Revue MC12-K-7 : application créée par `env.makeApp` (recette Windows).
  return env.makeApp({
    ...(secrets ? { secrets } : {}),
    settingsDir: join(root, `reglages-${name}`),
    defaultWorkspacesDir: join(root, 'espaces'),
    defaultUserName: name,
  });
}

/** A (Camille, propriétaire) inscrit ; Lou (lecture et écriture sur Alpha) ; point ; B rejoint sous Lou si `withB`. */
async function setup(opts: { withB?: boolean; vaultA?: MemorySecretStore; beforeArchive?: (a: BackendApp) => Promise<void>; registerA?: boolean } = {}) {
  env = testEnv();
  root = env.root;
  const a = app('Camille', opts.vaultA);
  const dirA = join(root, 'espaces', 'A');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const role = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
  if (opts.beforeArchive) await opts.beforeArchive(a);
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  // Connexions gardées plus longtemps que la réutilisation par le poste (tests sous charge, revue LK4-5).
  server!.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokA.token });
  if (opts.registerA !== false) await a.call('sync.register');
  const tokLou = await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });
  let b: BackendApp | null = null;
  let nodeB = '';
  if (opts.withB) {
    b = app('Poste-de-Lou');
    nodeB = (await b.call('sync.join', { url, profile: 'poste', token: tokLou.token, directory: join(root, 'espaces', 'B') })).node;
    await b.call('access.selectAccount', { accountId: lou.id });
  }
  const http = async (method: 'GET' | 'POST', path: string, token: string, body?: unknown) => {
    const res = await fetch(`${url}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  };
  const op = (over: Record<string, unknown> = {}) => ({
    id: newId(),
    method: 'items.create',
    params: { projectId: alpha.id, typeKey: 'action', title: 'Envoi direct' },
    createdIds: [newId()],
    baseRevs: {},
    accountId: lou.id,
    accountName: 'Lou',
    hlc: formatHlc({ wall: Date.now(), counter: 0, node: nodeB }),
    at: new Date().toISOString(),
    node: nodeB,
    ...over,
  });
  return { a, b, p, alpha, camille, lou, url, tokA, tokLou, nodeB, http, op, authority, dirA };
}

describe('sécurité du point', () => {
  it('M3-K-3, K9, K10 : compte désactivé refusé sur toutes les routes, lecture comprise ; réactivation', async () => {
    const s = await setup({ withB: true });
    const row = (await s.a.call('access.accounts')).find((x) => x.id === s.lou.id)!;
    await s.a.call('access.updateAccount', { id: s.lou.id, rev: row.rev, active: false });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    for (const [method, path] of [
      ['GET', '/v1/ops?after=0'],
      ['GET', '/v1/snapshot'],
      ['POST', '/v1/register'],
      ['POST', '/v1/ops'],
      ['GET', '/v1/health'],
    ] as const) {
      const r = await s.http(method, path, s.tokLou.token, method === 'POST' ? { node: s.nodeB, ops: [] } : undefined);
      expect(r.status, path).toBe(403);
      expect(r.json?.message, path).toMatch(/Compte désactivé/);
    }
    // K10 : aucun jeton émis pour un compte désactivé.
    expect((await s.http('POST', '/v1/tokens', BOOT, { accountId: s.lou.id })).status).toBe(403);
    // Réactivation : l'accès revient (le jeton n'a pas été révoqué).
    const row2 = (await s.a.call('access.accounts')).find((x) => x.id === s.lou.id)!;
    await s.a.call('access.updateAccount', { id: s.lou.id, rev: row2.rev, active: true });
    await s.a.call('sync.syncNow');
    expect((await s.http('GET', '/v1/ops?after=0', s.tokLou.token)).status).toBe(200);
  });

  it('M3-K-4 : le point impose le nom du compte du jeton (historique)', async () => {
    const s = await setup({ withB: true });
    const forged = s.op({ accountName: 'Camille (administratrice)' });
    const r = await s.http('POST', '/v1/ops', s.tokLou.token, { node: s.nodeB, ops: [forged] });
    expect((r.json!.results as { status: string }[])[0]).toMatchObject({ status: 'applied' });
    const created = (forged.createdIds as string[])[0]!;
    const ev = s.p.requireSession().db.get<{ actor_name: string; actor_id: string }>('SELECT actor_name, actor_id FROM events WHERE entity_id = ? ORDER BY seq LIMIT 1', created)!;
    expect(ev).toEqual({ actor_name: 'Lou', actor_id: s.lou.id });
    await s.a.call('sync.syncNow');
    expect((await s.a.call('history.list', { entityId: created, limit: 5 })).every((e) => e.actorName === 'Lou')).toBe(true);
  });

  it('M3-K-11, K5, K8 : nœud d’un autre compte ou inventé, horodatage illisible, heure future, autre nœud que l’envoi ; jeton de compte sans droit d’émettre', async () => {
    const s = await setup({ withB: true });
    const status = async (body: unknown) => ((await s.http('POST', '/v1/ops', s.tokLou.token, body)).json!.results as { status: string; message?: string }[])[0]!;
    expect(await status({ node: 'noeud-invente', ops: [s.op({ node: 'noeud-invente', hlc: formatHlc({ wall: Date.now(), counter: 0, node: 'noeud-invente' }) })] })).toMatchObject({ status: 'refused', message: expect.stringMatching(/Nœud non attribué/) });
    expect(await status({ node: s.nodeB, ops: [s.op({ hlc: 'illisible' })] })).toMatchObject({ status: 'refused', message: expect.stringMatching(/Horodatage illisible/) });
    // Heure en avance : réponse transitoire, sans trace au point (revue LK3-2).
    const ahead = s.op({ at: new Date(Date.now() + 3_600_000).toISOString() });
    expect(await status({ node: s.nodeB, ops: [ahead] })).toMatchObject({ status: 'retry', message: expect.stringMatching(/en avance de 60 min/) });
    expect(s.p.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_authority_log WHERE id = ?', ahead.id)!.n).toBe(0);
    // LK3-5, L4 : nœud attribué par le point à un autre compte (Camille), envoyé avec le jeton de Lou.
    const nodeA = (await s.a.call('sync.node')).node!;
    expect(await status({ node: nodeA, ops: [s.op({ node: nodeA, hlc: formatHlc({ wall: Date.now(), counter: 0, node: nodeA }) })] })).toMatchObject({ status: 'refused', message: expect.stringMatching(/Nœud non attribué à ce compte/) });
    // LK3-5, L5 : horodatage logique d'un autre nœud que celui de l'opération.
    expect(await status({ node: s.nodeB, ops: [s.op({ hlc: formatHlc({ wall: Date.now(), counter: 0, node: nodeA }) })] })).toMatchObject({ status: 'refused', message: expect.stringMatching(/Horodatage d’un autre nœud/) });
    // K5 : opération d'un autre nœud que celui de l'envoi.
    expect(await status({ node: s.nodeB, ops: [s.op({ node: 'autre' })] })).toMatchObject({ status: 'refused', message: expect.stringMatching(/autre nœud/) });
    expect(s.p.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM items WHERE title = 'Envoi direct'`)!.n).toBe(0);
    // K8 : un jeton de compte n'émet ni ne révoque de jeton (jeton d'amorçage seulement).
    expect((await s.http('POST', '/v1/tokens', s.tokA.token, { accountId: s.lou.id })).status).toBe(403);
    expect((await s.http('POST', '/v1/tokens/revoke', s.tokLou.token, { accountId: s.lou.id })).status).toBe(403);
  });
});

describe('gardes et comportements annoncés (M3-K-8)', () => {
  it('K19, K20 : une opération refusée n’est ni distribuée ni journalisée appliquée ; K15, K16 : heure d’origine gardée au point et à la réception', async () => {
    const s = await setup({ withB: true });
    const refused = s.op({ params: { projectId: newId(), typeKey: 'action', title: 'Projet inconnu' } });
    const r = await s.http('POST', '/v1/ops', s.tokLou.token, { node: s.nodeB, ops: [refused] });
    expect((r.json!.results as { status: string }[])[0]!.status).toBe('refused');
    expect(s.p.requireSession().db.get<{ status: string }>('SELECT status FROM sync_authority_log WHERE id = ?', refused.id)).toEqual({ status: 'refused' });
    const pull = await s.http('GET', '/v1/ops?after=0', s.tokLou.token);
    expect((pull.json!.ops as { id: string }[]).map((o) => o.id)).not.toContain(refused.id);

    // Heure d'origine : la création faite sur A garde son heure au point et sur B.
    const item = await s.a.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Heure d’origine' });
    // Heure de l'opération capturée sur A (heure d'origine transmise au rejeu).
    const at = s.a.requireSession().db.get<{ at: string }>(`SELECT at FROM sync_ops WHERE created_ids LIKE ?`, `%${item.id}%`)!.at;
    await new Promise((res) => setTimeout(res, 30));
    await s.a.call('sync.syncNow');
    await s.b!.call('sync.syncNow');
    expect(s.p.requireSession().db.get<{ at: string }>('SELECT at FROM events WHERE entity_id = ? ORDER BY seq LIMIT 1', item.id)!.at).toBe(at);
    expect(s.b!.requireSession().db.get<{ at: string }>('SELECT at FROM events WHERE entity_id = ? ORDER BY seq LIMIT 1', item.id)!.at).toBe(at);
  });

  it('K12 : les opérations d’un autre compte que celui du jeton restent en attente ; K14 : réinscription, ancien nœud, renvoi explicite (M3-K-7)', async () => {
    const s = await setup({ withB: true });
    // Sur B, une autre personne choisit le compte de Camille (aucune authentification locale) et écrit.
    await s.b!.call('access.selectAccount', { accountId: s.camille.id });
    await s.b!.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Au nom de Camille sur B' });
    await s.b!.call('access.selectAccount', { accountId: s.lou.id });
    const run = await s.b!.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0 });
    expect(run.message).toMatch(/en attente \(autre compte ou ancien nœud\)/);
    // CH-80 / constat B-17 : le journal est filtré par compte choisi — l'opération en attente de Camille n'est
    // pas visible sous le compte de Lou ; elle reste en attente et réapparaît sous son propre compte.
    expect((await s.b!.call('sync.journal')).counts.pending).toBe(0);
    await s.b!.call('access.selectAccount', { accountId: s.camille.id });
    expect((await s.b!.call('sync.journal')).counts.pending).toBe(1);
    await s.b!.call('access.selectAccount', { accountId: s.lou.id });

    // K14 : une opération de Lou en attente, puis réinscription : ancien nœud → locale, jamais renvoyée en silence.
    const lou = await s.b!.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Avant réinscription' });
    // LK3-9 : un poste inscrit (nœud lisible) ne se réinscrit pas sans confirmation, ni sous un autre compte que celui
    // du jeton.
    await expect(s.b!.call('sync.register')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/déjà inscrit au point.*Confirmez la réinscription/) });
    await s.b!.call('access.selectAccount', { accountId: s.camille.id });
    await expect(s.b!.call('sync.register', { confirm: true })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/appartient au compte « Lou » ; le compte choisi sur ce poste est « Camille »/) });
    await s.b!.call('access.selectAccount', { accountId: s.lou.id });
    expect((await s.b!.call('sync.journal')).entries.find((e) => e.reason === 'old-node')).toBeUndefined();
    await s.b!.call('sync.register', { confirm: true });
    let j = await s.b!.call('sync.journal');
    const old = j.entries.find((e) => e.reason === 'old-node')!;
    expect(old).toMatchObject({ state: 'local', resendable: true });
    expect(await s.b!.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0 });
    await expect(s.a.call('items.get', { id: lou.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Renvoi explicite.
    expect(await s.b!.call('sync.syncNow', { resend: [old.id] })).toMatchObject({ ok: true, sent: 1 });
    await s.a.call('sync.syncNow');
    expect((await s.a.call('items.get', { id: lou.id })).title).toBe('Avant réinscription');
    j = await s.b!.call('sync.journal');
    expect(j.entries.find((e) => e.id === old.id)).toBeUndefined();
  });

  it('K13 : un espace restauré d’un état ancien ne s’inscrit pas quand le point a avancé', async () => {
    const s = await setup();
    await s.a.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Au point' });
    await s.a.call('sync.syncNow');
    const c = app('Poste-C');
    const dirC = join(root, 'espaces', 'C');
    await c.call('backup.restore', { path: join(root, 'etat-initial.zip'), directory: dirC, copy: { name: 'Copie' } });
    await c.call('workspace.open', { directory: dirC });
    await c.call('access.selectAccount', { accountId: s.camille.id });
    await c.call('sync.configure', { url: s.url, profile: 'poste' });
    await c.call('sync.setToken', { token: s.tokLou.token });
    // Compte choisi = titulaire du jeton (sinon le point refuse d'abord pour ce motif, LK4-8).
    await c.call('access.selectAccount', { accountId: s.lou.id });
    await expect(c.call('sync.register')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/a déjà reçu 1 opération/) });
    // g46 (revue de V2-7) : la sortie dite est un écran qui existe, jamais une méthode d'API.
    const refus = await c.call('sync.register').then(() => '', (e: Error) => e.message);
    expect(refus).toContain('assistant « Rejoindre une équipe »');
    expect(refus).not.toMatch(/sync\.join|par l’API/);
    expect(await c.call('sync.node')).toMatchObject({ state: 'not-registered' });
  });
});

describe('références, atomicité, lots', () => {
  it('M3-K-1 : créations parallèles hors ligne : écart de référence détecté et présenté des deux côtés', async () => {
    const s = await setup({ withB: true });
    const onA = await s.a.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Créée sur A' });
    const onB = await s.b!.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Créée sur B' });
    expect(onA.ref).toBe(onB.ref);
    await s.a.call('sync.syncNow');
    await s.b!.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    const pointRef = (id: string) => s.p.requireSession().db.get<{ ref: string }>('SELECT ref FROM items WHERE id = ?', id)!.ref;
    const jB = await s.b!.call('sync.journal');
    const jA = await s.a.call('sync.journal');
    // B : sa création a reçu une autre référence au point ; A : la création de B, rejouée ici, aussi.
    expect(jB.divergences).toEqual(expect.arrayContaining([expect.objectContaining({ entityId: onB.id, localRef: onB.ref, pointRef: pointRef(onB.id) })]));
    expect(jA.divergences.length + jB.divergences.length).toBeGreaterThanOrEqual(1);
    expect(pointRef(onB.id)).not.toBe(onB.ref);
  });

  it('M3-K-2 : journal du point écrit dans la transaction du rejeu : sans journal, pas d’objet ; renvoi ensuite appliqué', async () => {
    const s = await setup({ withB: true });
    const item = await s.b!.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Atomique' });
    const db = s.p.requireSession().db;
    db.exec('ALTER TABLE sync_authority_log RENAME TO sync_authority_log_panne');
    const broken = await s.b!.call('sync.syncNow');
    expect(broken.ok).toBe(false);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE id = ?', item.id)!.n).toBe(0);
    db.exec('ALTER TABLE sync_authority_log_panne RENAME TO sync_authority_log');
    expect(await s.b!.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    await s.a.call('sync.syncNow');
    expect((await s.a.call('items.get', { id: item.id })).title).toBe('Atomique');
  });

  it('M3-K-17 : une opération trop volumineuse est présentée, jamais bloquante', async () => {
    const s = await setup({ withB: true });
    const big = await s.b!.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Grosse' });
    const small = await s.b!.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Petite' });
    const sB = s.b!.requireSession();
    const row = sB.db.get<{ id: string }>(`SELECT id FROM sync_ops WHERE created_ids LIKE ?`, `%${big.id}%`)!;
    sB.db.run('UPDATE sync_ops SET params = ? WHERE id = ?', JSON.stringify({ projectId: s.alpha.id, typeKey: 'action', title: 'x'.repeat(5 * 1024 * 1024) }), row.id);
    expect(await s.b!.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect((await s.b!.call('sync.journal')).entries.find((e) => e.id === row.id)).toMatchObject({ state: 'local', reason: 'too-large' });
    await s.a.call('sync.syncNow');
    expect((await s.a.call('items.get', { id: small.id })).title).toBe('Petite');
  });
});

describe('poste non inscrit, coffre illisible, rejoindre', () => {
  it('M3-K-6 : écriture en équipe d’un poste non inscrit : « locale : poste non inscrit », renvoyable ; concordance à l’inscription d’origine', async () => {
    // Écriture sur A après l'archive d'état initial, avant l'inscription : inscription refusée, écriture nommée.
    const s = await setup({ registerA: false });
    await s.a.call('items.create', { projectId: s.alpha.id, typeKey: 'action', title: 'Après l’archive' });
    const j = await s.a.call('sync.journal');
    expect(j.entries).toEqual([expect.objectContaining({ state: 'local', reason: 'not-registered', resendable: true })]);
    await expect(s.a.call('sync.register')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/1 écriture faite sur ce poste après l’état initial du point/) });
    expect(await s.a.call('sync.node')).toMatchObject({ state: 'not-registered' });
  });

  it('M3-K-5 : coffre illisible : état sans rejet ; ressaisie du jeton et réinscription par un membre (sans administration)', async () => {
    // Un seul environnement de test, créé par `setup` (revue MC13-K-5 : aucun dossier temporaire laissé).
    const vault = new FlakySecrets();
    const s0 = await (async () => {
      const s = await setup({ withB: false });
      return s;
    })();
    // B rejoint avec un coffre qui deviendra illisible.
    const b = app('Poste-de-Lou', vault);
    const dirB = join(root, 'espaces', 'B');
    await b.call('sync.join', { url: s0.url, profile: 'poste', token: s0.tokLou.token, directory: dirB });
    await b.call('access.selectAccount', { accountId: s0.lou.id });
    await b.call('items.create', { projectId: s0.alpha.id, typeKey: 'action', title: 'Pendant la panne' });
    vault.unreadable = true;
    await b.call('workspace.close');
    await b.call('workspace.open', { directory: dirB });
    const st = await b.call('sync.status');
    expect(st).toMatchObject({ token: 'unreadable', node: { state: 'unreadable' } });
    expect((await b.call('sync.test')).message).toMatch(/Coffre du poste illisible/);
    // Nouveau trousseau : jeton ressaisi, réinscription par Lou (membre sans administration).
    vault.unreadable = false;
    for (const k of vault.keys()) vault.delete(k);
    await b.call('sync.setToken', { token: s0.tokLou.token });
    expect((await b.call('sync.register')).node).toMatchObject({ state: 'registered' });
    const j = await b.call('sync.journal');
    const pending = j.entries.filter((e) => e.state === 'pending' || e.resendable);
    expect(pending.length).toBeGreaterThan(0);
  });

  it('M3-K-9 : rejoindre dans un dossier non vide est refusé avant de fermer l’espace ouvert', async () => {
    const s = await setup();
    const full = join(root, 'plein');
    mkdirSync(full);
    writeFileSync(join(full, 'fichier.txt'), 'x');
    await expect(s.a.call('sync.join', { url: s.url, profile: 'poste', token: s.tokLou.token, directory: full })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’est pas vide/) });
    expect((await s.a.call('workspace.current'))?.directory).toBe(s.dirA);
  });
});
