/**
 * Conflits de synchronisation (C4, ADR-K9 ; tableau de `docs/conception/COLLABORATION.md` §6) : deux postes (A :
 * Camille, B : Lou) et un point réels, en processus, travail hors ligne simulé par l'ordre des synchronisations.
 */
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let root: string;
let server: Server | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  env.cleanup();
});

/** Application de test (revue MC11-K-9 : toujours par `env.makeApp`). */
/**
 * Compte rendu du dernier réalignement (`sync.realigned`, R-48 L2-c) : la perte du projet est dite, jamais silencieuse
 * (revue du 2026-10-14 zone 2 M4/m1 — la seule présence de la ligne ne prouvait pas que le conflit retiré y est compté).
 */
const realignedReport = (x: BackendApp) =>
  JSON.parse(x.requireSession().db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned' ORDER BY seq DESC LIMIT 1`)!.data) as {
    conflictsDropped: number;
    divergencesDropped: number;
  };
/** Paramètres des opérations refusées gardées au journal du poste : la saisie hors ligne reste lisible après réalignement. */
const refusedParams = (x: BackendApp, method: string) =>
  x.requireSession().db.all<{ params: string }>(`SELECT params FROM sync_ops WHERE state = 'refused' AND method = ? ORDER BY local_seq`, method).map((r) => JSON.parse(r.params) as Record<string, unknown>);

/** Cas à réalignement complet (sauvegarde, restaurations, réouverture d'espace) : ~1 s sous Linux, délai propre. */
const REALIGN_TIMEOUT = 60_000;

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

async function setup() {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const item = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Préparer le comité', fields: { description: 'Base', priorite: 'normale' } });
  const decision = await a.call('items.create', { projectId: alpha, typeKey: 'decision', title: 'Choisir le prestataire' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const role = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  const assignment = await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  await openPointWorkspace(p, join(root, 'point'), archive);
  const authority = new PointAuthority(p, join(root, 'point'));
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Poste-de-Lou');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  const get = async (x: BackendApp, id: string) => x.call('items.get', { id });
  const pointItem = (id: string) => p.requireSession().db.get<{ title: string; fields: string; state: string; deleted_at: string | null }>('SELECT title, fields, state, deleted_at FROM items WHERE id = ?', id)!;
  /** Troisième poste (C, Zoé, lecture et écriture sur Alpha), rejoint après les autres. */
  const third = async () => {
    const zoe = await a.call('access.createAccount', { name: 'Zoé' });
    await a.call('access.assign', { accountId: zoe.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
    await a.call('sync.syncNow');
    const c = app('Poste-de-Zoe');
    await c.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: zoe.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'C') });
    await c.call('access.selectAccount', { accountId: zoe.id });
    await b.call('sync.syncNow');
    return { c, zoe };
  };
  return { a, b, p, authority, alpha, item, decision, camille, lou, assignment, get, pointItem, third };
}

describe('C4 : tableau des situations (COLLABORATION.md §6)', () => {
  it('deux postes modifient des champs différents : fusion automatique, tracée ; les trois espaces convergent', async () => {
    const s = await setup();
    const onA = await s.get(s.a, s.item.id);
    const onB = await s.get(s.b, s.item.id);
    await s.a.call('items.update', { id: s.item.id, rev: onA.rev, title: 'Préparer le comité (A)' });
    await s.b.call('items.update', { id: s.item.id, rev: onB.rev, fields: { priorite: 'haute' } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, received: 1, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    for (const x of [s.a, s.b]) expect(await s.get(x, s.item.id)).toMatchObject({ title: 'Préparer le comité (A)', fields: expect.objectContaining({ priorite: 'haute', description: 'Base' }) });
    expect(JSON.parse(s.pointItem(s.item.id).fields)).toMatchObject({ priorite: 'haute', description: 'Base' });
    expect(s.p.requireSession().db.get<{ message: string }>(`SELECT message FROM sync_authority_log WHERE message LIKE 'Fusion automatique%'`)).toBeTruthy();
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  it('fusion : un correctif complet (toutes les clés renvoyées) n’écrase pas une clé changée ailleurs (opération réduite)', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, fields: { description: 'Changée par A' } });
    // B renvoie toutes les clés lues, dont la description inchangée pour lui.
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { description: 'Base', priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 1, refused: 0 });
    expect(JSON.parse(s.pointItem(s.item.id).fields)).toMatchObject({ description: 'Changée par A', priorite: 'haute' });
  });

  it('même champ : conflit présenté ; réalignement sur le point ; « garder la mienne » : les deux valeurs dans l’historique', async () => {
    const s = await setup();
    const onA = await s.get(s.a, s.item.id);
    const onB = await s.get(s.b, s.item.id);
    await s.a.call('items.update', { id: s.item.id, rev: onA.rev, fields: { description: 'Version de A' } });
    await s.b.call('items.update', { id: s.item.id, rev: onB.rev, fields: { description: 'Version de B' } });
    await s.a.call('sync.syncNow');
    const run = await s.b.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0, refused: 1, received: 1, receivedFailed: 0 });
    // B est réaligné sur le point (valeur de A) ; son choix reste dans le conflit.
    expect((await s.get(s.b, s.item.id)).fields.description).toBe('Version de A');
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'same-field', entityId: s.item.id, state: 'open', choices: ['mine', 'theirs', 'manual', 'acknowledge'], fields: [{ key: 'fields.description', base: 'Base', mine: 'Version de B', theirs: 'Version de A' }] });
    // Camille ne voit pas le conflit de Lou, ni sur son poste ni sur celui de Lou.
    expect(await s.a.call('sync.conflicts')).toEqual([]);
    await s.b.call('access.selectAccount', { accountId: s.camille.id });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    await expect(s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await s.b.call('access.selectAccount', { accountId: s.lou.id });
    const resolved = await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'mine' });
    expect(resolved).toMatchObject({ state: 'resolved', resolution: 'mine', resolvedBy: 'Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.a.call('sync.syncNow');
    expect((await s.get(s.a, s.item.id)).fields.description).toBe('Version de B');
    const history = s.p.requireSession().db.all<{ changes: string }>(`SELECT changes FROM events WHERE entity_id = ? AND action = 'updated' ORDER BY seq`, s.item.id).map((e) => e.changes).join(' ');
    expect(history).toContain('Version de A');
    expect(history).toContain('Version de B');
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect(await s.b.call('sync.conflicts', { state: 'resolved' })).toHaveLength(1);
  });

  it('même champ, « garder celle du point » : réaligné, rien d’envoyé ; « saisir » : valeur choisie envoyée', async () => {
    const s = await setup();
    for (const [x, v] of [[s.a, 'A1'], [s.b, 'B1']] as const) await x.call('items.update', { id: s.item.id, rev: (await s.get(x, s.item.id)).rev, title: v });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c1] = await s.b.call('sync.conflicts');
    await s.b.call('sync.resolveConflict', { id: c1!.id, choice: 'theirs' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 0 });
    expect((await s.get(s.b, s.item.id)).title).toBe('A1');
    // Nouveau conflit, arbitré par une valeur saisie.
    for (const [x, v] of [[s.a, 'A2'], [s.b, 'B2']] as const) await x.call('items.update', { id: s.item.id, rev: (await s.get(x, s.item.id)).rev, title: v });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c2] = await s.b.call('sync.conflicts');
    await expect(s.b.call('sync.resolveConflict', { id: c2!.id, choice: 'manual' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await s.b.call('sync.resolveConflict', { id: c2!.id, choice: 'manual', values: { title: 'Titre commun' } });
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    expect((await s.get(s.a, s.item.id)).title).toBe('Titre commun');
  });

  it('transition devenue invalide : refusée avec sa cause, présentée ; rien n’est perdu', async () => {
    const s = await setup();
    const dA = await s.get(s.a, s.decision.id);
    const dB = await s.get(s.b, s.decision.id);
    await s.a.call('items.transition', { id: s.decision.id, rev: dA.rev, to: 'abandonnee', comment: 'Plus nécessaire' });
    await s.b.call('items.transition', { id: s.decision.id, rev: dB.rev, to: 'abandonnee', comment: 'Aussi' });
    // Même transition des deux côtés : état de départ changé → conflit (jamais appliquée deux fois en silence).
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1, receivedFailed: 0 });
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'transition-invalid', fields: [{ key: 'state', base: 'a_instruire', mine: 'abandonnee', theirs: 'abandonnee' }], choices: ['mine', 'theirs', 'acknowledge'] });
    expect((await s.get(s.b, s.decision.id)).state).toBe('abandonnee');
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' });
  });

  it('suppression d’un côté, modification de l’autre : conflit présenté ; restauration possible (« garder la mienne »)', async () => {
    const s = await setup();
    await s.a.call('items.delete', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { description: 'Modifiée hors ligne' } });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1, received: 1, receivedFailed: 0 });
    expect((await s.get(s.b, s.item.id)).deletedAt).not.toBeNull();
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'deleted-modified', choices: ['mine', 'theirs', 'acknowledge'] });
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'mine' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await s.a.call('sync.syncNow');
    const onA = await s.get(s.a, s.item.id);
    expect(onA.deletedAt).toBeNull();
    expect(onA.fields.description).toBe('Modifiée hors ligne');
    expect(s.pointItem(s.item.id).deleted_at).toBeNull();
  });

  it('suppression d’un objet modifié ailleurs depuis la lecture : conflit ; « garder celle du point » garde l’objet', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Modifiée par A' });
    await s.b.call('items.delete', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1, received: 1, receivedFailed: 0 });
    // Réaligné : l'objet, supprimé ici seulement, est restauré avec la modification du point.
    expect(await s.get(s.b, s.item.id)).toMatchObject({ deletedAt: null, title: 'Modifiée par A' });
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'deleted-modified', fields: [{ key: 'deleted', mine: true }] });
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' });
    expect(s.pointItem(s.item.id).deleted_at).toBeNull();
  });

  it('droit retiré pendant un travail hors ligne : opération refusée, conservée au journal ; le conflit part avec le projet perdu', async () => {
    const s = await setup();
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Par Lou hors ligne' });
    await s.a.call('access.unassign', { id: s.assignment.id });
    await s.a.call('sync.syncNow');
    // Lou ne lit plus rien : la copie est réalignée (R-48, L2-c) — le conflit « droit retiré » du projet perdu est
    // retiré avec elle (tracé dans `sync.realigned`) ; le refus reste au journal, jamais effacé.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1, realigned: true });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect(s.b.requireSession().db.get('SELECT 1 AS x FROM projects WHERE id = ?', s.alpha)).toBeUndefined();
    expect(realignedReport(s.b)).toMatchObject({ conflictsDropped: 1 });
    expect((await s.b.call('sync.journal')).entries.find((e) => e.state === 'refused')).toMatchObject({ method: 'items.update' });
    expect(refusedParams(s.b, 'items.update')).toEqual([expect.objectContaining({ id: s.item.id, title: 'Par Lou hors ligne' })]);
  }, REALIGN_TIMEOUT);

  it('références créées hors ligne sur deux postes : écart présenté comme conflit « référence » (acquitté)', async () => {
    const s = await setup();
    await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Créée sur A' });
    await s.b.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Créée sur B' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const refs = (await s.b.call('sync.conflicts')).filter((c) => c.kind === 'reference');
    expect(refs.length).toBeGreaterThanOrEqual(1);
    expect(refs[0]).toMatchObject({ choices: ['acknowledge'] });
    await s.b.call('sync.resolveConflict', { id: refs[0]!.id, choice: 'acknowledge' });
  });

  it('code de projet en double : conflit ; nouveau code saisi, création renvoyée et appliquée', async () => {
    const s = await setup();
    // Lou peut créer des projets (rôle sur l'espace), reçu par B avant le travail hors ligne.
    const creator = await s.a.call('access.createRole', { name: 'Création', permissions: [{ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await s.a.call('access.assign', { accountId: s.lou.id, roleId: creator.id, scope: { kind: 'workspace' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('projects.create', { name: 'Beta A', methodKey: 'builtin.simple', code: 'BET' });
    const onB = await s.b.call('projects.create', { name: 'Beta B', methodKey: 'builtin.simple', code: 'BET' });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1 });
    const [c] = (await s.b.call('sync.conflicts')).filter((x) => x.kind === 'project-code');
    expect(c).toMatchObject({ entityId: onB.id, choices: ['manual', 'acknowledge'] });
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'manual', values: { code: 'BEB' } });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(s.p.requireSession().db.get<{ code: string }>('SELECT code FROM projects WHERE id = ?', onB.id)!.code).toBe('BEB');
  });

  it('C4 (L1) : journal lu pendant qu’une synchronisation attend le point : aucune opération « en cours » de la méthode du poste', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Envoyée' });
    // Relais qui retarde la lecture des opérations : la synchronisation de A attend pendant qu'on lit son journal.
    const pointUrl = (await s.a.call('sync.status')).point!.url;
    const up = new URL(pointUrl);
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => (release = r));
    const relay = createServer((req, res) => {
      const go = () => {
        const u = httpRequest({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
          res.writeHead(r.statusCode ?? 500, r.headers);
          r.pipe(res);
        });
        req.pipe(u);
      };
      if (req.method === 'GET' && req.url?.startsWith('/v1/ops')) void held.then(go);
      else go();
    });
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    try {
      const url = `http://127.0.0.1:${(relay.address() as AddressInfo).port}`;
      const camille = s.camille;
      await s.a.call('sync.configure', { url, profile: 'poste' });
      await s.a.call('sync.setToken', { token: (await s.a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
      await s.a.call('sync.register', { confirm: true });
      await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Envoyée 2' });
      const running = s.a.call('sync.syncNow');
      await new Promise((r) => setTimeout(r, 150));
      const j = await s.a.call('sync.journal');
      expect(j.counts.open).toBe(0);
      expect(j.entries.filter((e) => e.method.startsWith('sync.'))).toEqual([]);
      release();
      expect(await running).toMatchObject({ ok: true });
    } finally {
      release();
      relay.closeAllConnections?.();
      await new Promise<void>((r) => relay.close(() => r()));
    }
  });

});

describe('revue du moment C (MC10-K-1 à MC10-K-4)', () => {
  it('MC10-K-1 (K3) : proposition acceptée sur A, modification hors ligne de B sur le même champ : conflit, rien d’écrasé', async () => {
    const s = await setup();
    const onA = await s.get(s.a, s.item.id);
    const prop = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'update', itemId: s.item.id, baseRev: onA.rev, payload: { fields: { description: 'Acceptée sur A' } } });
    await s.a.call('proposals.accept', { id: prop.id });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { description: 'Hors ligne sur B' } });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1 });
    expect(JSON.parse(s.pointItem(s.item.id).fields).description).toBe('Acceptée sur A');
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'same-field', fields: [{ key: 'fields.description', mine: 'Hors ligne sur B', theirs: 'Acceptée sur A' }] });
  });

  it('MC10-K-1 (K3b) : proposition acceptée sur A, autre champ modifié sur B : fusion, la valeur acceptée est gardée', async () => {
    const s = await setup();
    const prop = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'update', itemId: s.item.id, baseRev: (await s.get(s.a, s.item.id)).rev, payload: { fields: { description: 'Acceptée sur A' } } });
    await s.a.call('proposals.accept', { id: prop.id });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { description: 'Base', priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 1, refused: 0 });
    expect(JSON.parse(s.pointItem(s.item.id).fields)).toMatchObject({ description: 'Acceptée sur A', priorite: 'haute' });
  });

  it('MC10-K-2 (K1, K1b) : une clé en conflit et une autre non : toute l’opération présentée ; « garder la mienne » envoie les deux', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B', fields: { priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    expect(c!.fields.map((f) => f.key).sort()).toEqual(['fields.priorite', 'title']);
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'mine' });
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    expect(await s.get(s.a, s.item.id)).toMatchObject({ title: 'Titre de B', fields: expect.objectContaining({ priorite: 'haute' }) });
    expect(await s.get(s.b, s.item.id)).toMatchObject({ title: 'Titre de B', fields: expect.objectContaining({ priorite: 'haute' }) });
  });

  it('MC10-K-3 (K2) : réponse d’un refus pour conflit perdue : la reprise rend le conflit, présenté', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'B' });
    await s.a.call('sync.syncNow');
    // Relais devant le point : la première réponse d'envoi de B est perdue (le point a traité et mémorisé le conflit).
    const up = new URL((await s.b.call('sync.status')).point!.url);
    let cut = 0;
    const relay = createServer((req, res) => {
      const u = httpRequest({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
        if (req.method === 'POST' && req.url === '/v1/ops' && cut++ === 0) {
          r.resume();
          r.on('end', () => req.socket.destroy());
          return;
        }
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
      });
      req.pipe(u);
    });
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    try {
      const url = `http://127.0.0.1:${(relay.address() as AddressInfo).port}`;
      // Suivre le point à l'adresse du relais : capacité d'administration (choisie le temps de l'appel).
      await s.b.call('access.selectAccount', { accountId: s.camille.id });
      await s.b.call('sync.movePoint', { url });
      await s.b.call('access.selectAccount', { accountId: s.lou.id });
      expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1 });
      expect(cut).toBe(2);
      const [c] = await s.b.call('sync.conflicts');
      expect(c).toMatchObject({ kind: 'same-field', fields: [{ key: 'title', mine: 'B', theirs: 'A' }] });
    } finally {
      relay.closeAllConnections?.();
      await new Promise<void>((r) => relay.close(() => r()));
    }
  });

  it('MC10-K-4 (K4) : droit retiré et code en double : projet perdu, le conflit part avec la copie réalignée (rien à arbitrer ici)', async () => {
    const s = await setup();
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Par Lou hors ligne' });
    await s.a.call('access.unassign', { id: s.assignment.id });
    await s.a.call('sync.syncNow');
    // La seule attribution de Lou portait Alpha : portée vide, copie réalignée (L2-c) — le conflit du projet perdu
    // est retiré avec elle ; rien n'est arbitrable ici, la trace `sync.realigned` garde le compte rendu.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1, realigned: true });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect(realignedReport(s.b)).toMatchObject({ conflictsDropped: 1 });
    expect(refusedParams(s.b, 'items.update')).toEqual([expect.objectContaining({ id: s.item.id, title: 'Par Lou hors ligne' })]);
  }, REALIGN_TIMEOUT);
});

describe('revue du moment C (MC11-K-1, MC11-K-2, MC11-K-7)', () => {
  it('MC11-K-1 (E2) : « garder celle du point » réaligne toutes les clés du conflit, sans rien envoyer', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B', fields: { priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    expect(c!.fields.map((f) => [f.key, f.mine, f.theirs])).toEqual(expect.arrayContaining([['title', 'Titre de B', 'Titre de A'], ['fields.priorite', 'haute', 'normale']]));
    expect(await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' })).toMatchObject({ state: 'resolved', resolution: 'theirs' });
    expect(await s.get(s.b, s.item.id)).toMatchObject({ title: 'Titre de A', fields: expect.objectContaining({ priorite: 'normale' }) });
    // Écriture locale seulement : rien à envoyer, point et A inchangés.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 0 });
    expect(s.pointItem(s.item.id)).toMatchObject({ title: 'Titre de A' });
    expect(JSON.parse(s.pointItem(s.item.id).fields).priorite).toBe('normale');
    await s.a.call('sync.syncNow');
    expect(await s.get(s.a, s.item.id)).toMatchObject({ title: 'Titre de A', fields: expect.objectContaining({ priorite: 'normale' }) });
  });

  it('MC11-K-1 (E1) : proposition acceptée sur A (titre), titre changé hors ligne sur B : « garder celle du point » donne à B la valeur acceptée', async () => {
    const s = await setup();
    const prop = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'update', itemId: s.item.id, baseRev: (await s.get(s.a, s.item.id)).rev, payload: { title: 'Titre accepté sur A' } });
    await s.a.call('proposals.accept', { id: prop.id });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B hors ligne' });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1 });
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'same-field', fields: [{ key: 'title', mine: 'Titre de B hors ligne', theirs: 'Titre accepté sur A' }] });
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' });
    expect((await s.get(s.b, s.item.id)).title).toBe('Titre accepté sur A');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 0 });
    expect(s.pointItem(s.item.id).title).toBe('Titre accepté sur A');
  });

  it('MC11-K-1 : valeur changée ici depuis le constat : gardée (jamais réécrite par une valeur plus ancienne du point)', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'A1' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'B1', fields: { priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    // Nouvelle saisie de B sur la priorité, après le constat : elle n'est pas écrasée par l'arbitrage.
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { priorite: 'basse' } });
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' });
    expect(await s.get(s.b, s.item.id)).toMatchObject({ title: 'A1', fields: expect.objectContaining({ priorite: 'basse' }) });
  });

  it('MC11-K-2 (E3) : proposition acceptée hors ligne, champ modifié ailleurs : conflit sur le champ, jamais « droit retiré »', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, fields: { description: 'Par A' } });
    const prop = await s.b.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'update', itemId: s.item.id, baseRev: (await s.get(s.b, s.item.id)).rev, payload: { fields: { description: 'Acceptée par Lou hors ligne' } } });
    await s.b.call('proposals.accept', { id: prop.id });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 2 });
    expect(JSON.parse(s.pointItem(s.item.id).fields).description).toBe('Par A');
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((c) => c.kind)).toEqual(['same-field']);
    expect(conflicts[0]).toMatchObject({
      entityId: s.item.id,
      message: expect.stringMatching(/proposition acceptée sur ce poste, non appliquée au point/),
      fields: [{ key: 'fields.description', mine: 'Acceptée par Lou hors ligne', theirs: 'Par A' }],
      choices: ['mine', 'theirs', 'manual', 'acknowledge'],
    });
    // Journal : le vrai motif, jamais un droit en cause.
    const refused = (await s.b.call('sync.journal')).entries.filter((e) => e.state === 'refused');
    expect(refused.map((e) => e.method).sort()).toEqual(['proposals.accept', 'proposals.create']);
    expect(refused.find((e) => e.method === 'proposals.accept')!.error).toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/proposition acceptée sur ce poste, non appliquée au point/) });
    // « Garder la mienne » : la valeur acceptée est envoyée et appliquée au point.
    await s.b.call('sync.resolveConflict', { id: conflicts[0]!.id, choice: 'mine' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 1, refused: 0 });
    expect(JSON.parse(s.pointItem(s.item.id).fields).description).toBe('Acceptée par Lou hors ligne');
  });

  it('MC11-K-2, MC12-K-4 (E13b) : proposition de création refusée pour droit retiré : acceptation refusée « droit retiré », un seul conflit à prendre en acte', async () => {
    const s = await setup();
    // Proposition de création sur B, acceptée hors ligne ; le droit de Lou est retiré entre-temps : la création est
    // refusée au point (droit retiré, présenté), et l'acceptation l'est à cause d'elle.
    const prop = await s.b.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Créée sur B' } });
    await s.b.call('proposals.accept', { id: prop.id });
    await s.a.call('access.unassign', { id: s.assignment.id });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 2, realigned: true });
    const log = s.p.requireSession().db.all<{ method: string; code: string; message: string }>(`SELECT json_extract(op, '$.method') AS method, code, message FROM sync_authority_log WHERE status = 'refused' ORDER BY rowid`);
    // Création refusée (droit retiré) ; acceptation refusée à cause d'elle : motif réel, pas un second « droit retiré ».
    expect(log.map((l) => l.method)).toEqual(['proposals.create', 'proposals.accept']);
    // Motif « droit retiré » repris de l'origine, jamais « aucun droit n'est en cause » (MC12-K-4, E13b).
    expect(log[1]!.message).toMatch(/^Refusée : droit retiré — l’opération « proposals\.create » de ce poste dont elle dépend a été refusée au point/);
    expect(log[1]!.message).not.toMatch(/aucun droit/);
    // Projet perdu : le conflit est retiré avec la copie réalignée ; les deux refus restent au journal.
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    const refused = (await s.b.call('sync.journal')).entries.filter((e) => e.state === 'refused');
    expect(refused.map((e) => e.method).sort()).toEqual(['proposals.accept', 'proposals.create']);
    expect(realignedReport(s.b)).toMatchObject({ conflictsDropped: 1 });
    expect(refusedParams(s.b, 'proposals.create')).toEqual([expect.objectContaining({ payload: { title: 'Créée sur B' } })]);
  }, REALIGN_TIMEOUT);

  it('MC11-K-7 : objets touchés de toutes les transactions d’une opération, fusionnés au journal du point', async () => {
    const s = await setup();
    const auth = s.authority as unknown as { pending: Map<string, unknown>; journalInReplay(tx: unknown): void };
    const session = s.p.requireSession();
    auth.pending.set('op-deux-transactions', { node: 'noeud-essai', stored: JSON.stringify({ id: 'op-deux-transactions', method: 'essai.multiple', params: {}, createdIds: [] }), createdIds: [], note: null });
    session.tx(() => auth.journalInReplay({ operationId: 'op-deux-transactions', session, notices: [{ entityId: 'objet-1' }, { entityId: 'objet-2' }] }));
    session.tx(() => auth.journalInReplay({ operationId: 'op-deux-transactions', session, notices: [{ entityId: 'objet-2' }, { entityId: s.item.id }] }));
    auth.pending.delete('op-deux-transactions');
    const row = session.db.get<{ entities: string; n: number }>(`SELECT entities, (SELECT COUNT(*) FROM sync_authority_log WHERE id = 'op-deux-transactions') AS n FROM sync_authority_log WHERE id = 'op-deux-transactions'`)!;
    expect(row.n).toBe(1);
    expect((JSON.parse(row.entities) as string[]).sort()).toEqual(['objet-1', 'objet-2', s.item.id].sort());
  });
});

describe('revue du moment C (MC12-K-1 à MC12-K-5)', () => {
  /** Proposition de modification créée et acceptée sur un poste (hors ligne). */
  const acceptUpdate = async (x: BackendApp, projectId: string, itemId: string, payload: { title?: string; fields?: Record<string, string> }) => {
    const prop = await x.call('proposals.create', { projectId, sourceKind: 'manual', kind: 'update', itemId, baseRev: (await x.call('items.get', { id: itemId })).rev, payload });
    await x.call('proposals.accept', { id: prop.id });
  };

  it('MC12-K-1 (E13) : droit retiré, proposition de modification acceptée hors ligne : « droit retiré » au journal ; conflit retiré avec le projet perdu', async () => {
    const s = await setup();
    await acceptUpdate(s.b, s.alpha, s.item.id, { fields: { description: 'Acceptée sur B' } });
    await s.a.call('access.unassign', { id: s.assignment.id });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 2, realigned: true });
    // Portée vide → copie réalignée (L2-c) : le conflit « droit retiré » du projet perdu part avec elle (tracé dans
    // `sync.realigned`) ; les refus gardent leur motif réel au journal — jamais un droit hors de cause.
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    const accept = (await s.b.call('sync.journal')).entries.find((e) => e.method === 'proposals.accept')!;
    expect(accept.error).toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/^Refusée : droit retiré/) });
    expect(accept.error!.message).not.toMatch(/modifié(?:s|\(s\))? sur un autre poste|aucun droit/);
    expect(JSON.parse(s.pointItem(s.item.id).fields).description).toBe('Base');
    expect(realignedReport(s.b).conflictsDropped).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(refusedParams(s.b, 'proposals.create'))).toContain('Acceptée sur B');
  }, REALIGN_TIMEOUT);

  it('MC12-K-4 (E12) : autre champ modifié au point, proposition acceptée hors ligne : message des faits, jamais « modifié sur un autre poste »', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, fields: { priorite: 'haute' } });
    await acceptUpdate(s.b, s.alpha, s.item.id, { fields: { description: 'Acceptée sur B' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'same-field', fields: [{ key: 'fields.description', mine: 'Acceptée sur B', theirs: 'Base' }] });
    expect(c!.message).not.toMatch(/sur un autre poste/);
    expect(c!.message).toMatch(/révision dépassée\)\. Valeur(?:s|\(s\))? de ce poste non appliquée(?:s|\(s\))? : fields\.description = « Acceptée sur B » ; valeur(?:s|\(s\))? du point : fields\.description = « Base »/);
  });

  it('MC12-K-5 (E16) : proposition de transition acceptée hors ligne, objet changé au point : conflit de statut ; « garder celle du point » réaligne sans rien envoyer', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, title: 'Choisir le prestataire (A)' });
    const prop = await s.b.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.b, s.decision.id)).rev, to: 'abandonnee' });
    await s.b.call('proposals.accept', { id: prop.id, note: 'Plus nécessaire' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'transition-invalid', entityId: s.decision.id, fields: [{ key: 'state', mine: 'abandonnee', theirs: 'a_instruire' }], message: expect.stringMatching(/changement de statut accepté sur ce poste \(Abandonnée\).*statut du point : À instruire/) });
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' });
    expect((await s.get(s.b, s.decision.id)).state).toBe('a_instruire');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 0 });
  });

  it('MC12-K-2 (E11b) : révision locale décalée par un conflit : une proposition acceptée ensuite au point s’applique ici', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await acceptUpdate(s.a, s.alpha, s.item.id, { fields: { description: 'Proposée plus tard sur A' } });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect((await s.get(s.b, s.item.id)).fields.description).toBe('Proposée plus tard sur A');
  });

  it('MC12-K-2 (E11) : après « garder celle du point », une proposition reçue ensuite s’applique ici', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B', fields: { priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' });
    await acceptUpdate(s.a, s.alpha, s.item.id, { fields: { description: 'Proposée après l’arbitrage' } });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(await s.get(s.b, s.item.id)).toMatchObject({ title: 'Titre de A', fields: expect.objectContaining({ priorite: 'normale', description: 'Proposée après l’arbitrage' }) });
  });

  it('MC12-K-2 (E10) : valeur du point changée par une proposition après le constat : « garder celle du point » garde la plus récente', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B', fields: { priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    await acceptUpdate(s.a, s.alpha, s.item.id, { fields: { priorite: 'basse' } });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ receivedFailed: 0 });
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' });
    expect(await s.get(s.b, s.item.id)).toMatchObject({ title: 'Titre de A', fields: expect.objectContaining({ priorite: 'basse' }) });
    expect(JSON.parse(s.pointItem(s.item.id).fields).priorite).toBe('basse');
  });

  it('MC12-K-3 (E15) : compte passé en lecture seule après le constat : « garder celle du point » réaligne quand même ; « prendre acte » offert', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B', fields: { priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    expect(c!.choices).toContain('acknowledge');
    // Lou passe en lecture seule sur Alpha.
    await s.a.call('access.unassign', { id: s.assignment.id });
    const reader = await s.a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await s.a.call('access.assign', { accountId: s.lou.id, roleId: reader.id, scope: { kind: 'project', projectId: s.alpha } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await expect(s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Essai' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' })).toMatchObject({ state: 'resolved', resolution: 'theirs', resolvedBy: 'Lou' });
    expect(await s.get(s.b, s.item.id)).toMatchObject({ title: 'Titre de A', fields: expect.objectContaining({ priorite: 'normale' }) });
    // Historique (MC13-K-3) : l'écriture de réalignement est nommée au compte qui arbitre, avec la mention.
    const last = s.b.requireSession().db.get<{ actor_id: string; actor_name: string }>(`SELECT actor_id, actor_name FROM events WHERE entity_id = ? ORDER BY seq DESC LIMIT 1`, s.item.id)!;
    expect(last.actor_name).toBe('Lou — réalignement sur le point (sans droit d’écriture)');
    // EC-56 : l'auteur inscrit est l'arbitre (`actorId`), le contrôle d'accès reste sur le compte emprunté.
    expect(last.actor_id).toBe(s.lou.id);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 0 });
  });
});

describe('revue du moment C (MC13-K-1 à MC13-K-4)', () => {
  const propose = async (x: BackendApp, projectId: string, itemId: string, payload: { title?: string; fields?: Record<string, string> }) =>
    x.call('proposals.create', { projectId, sourceKind: 'manual', kind: 'update', itemId, baseRev: (await x.call('items.get', { id: itemId })).rev, payload });
  /** Conflit de titre entre A et B (révision locale de B décalée de celle du point). */
  const clash = async (s: Awaited<ReturnType<typeof setup>>) => {
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    return (await s.b.call('sync.conflicts'))[0]!;
  };

  it('MC13-K-1 (E17, E17b) : après un refus et « garder celle du point », propositions émises depuis B appliquées au point, sans faux conflit', async () => {
    const s = await setup();
    const c = await clash(s);
    await s.b.call('sync.resolveConflict', { id: c.id, choice: 'theirs' });
    // E17 : proposition acceptée sur B ; E17b : proposition laissée en attente sur B.
    const accepted = await propose(s.b, s.alpha, s.item.id, { fields: { description: 'Acceptée sur B après l’arbitrage' } });
    await s.b.call('proposals.accept', { id: accepted.id });
    const pending = await propose(s.b, s.alpha, s.decision.id, { title: 'Proposée sur B' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect(JSON.parse(s.pointItem(s.item.id).fields).description).toBe('Acceptée sur B après l’arbitrage');
    await s.a.call('sync.syncNow');
    expect((await s.get(s.a, s.item.id)).fields.description).toBe('Acceptée sur B après l’arbitrage');
    expect((await s.a.call('proposals.list', { projectId: s.alpha })).map((p) => p.id)).toContain(pending.id);
  });

  it('MC13-K-1 (E17c, E17d) : conflit laissé ouvert, relire puis proposer : la proposition passe', async () => {
    const s = await setup();
    await clash(s);
    const p = await propose(s.b, s.alpha, s.item.id, { fields: { priorite: 'haute' } });
    await s.b.call('proposals.accept', { id: p.id });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(JSON.parse(s.pointItem(s.item.id).fields).priorite).toBe('haute');
  });

  it('MC13-K-1 : modification concurrente réelle depuis la base du poste : la proposition reste refusée et présentée', async () => {
    const s = await setup();
    const p = await propose(s.b, s.alpha, s.item.id, { fields: { description: 'Proposée sur B' } });
    await s.b.call('proposals.accept', { id: p.id });
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, fields: { description: 'Par A' } });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 2 });
    expect((await s.b.call('sync.conflicts')).map((c) => c.kind)).toEqual(['same-field']);
    expect(JSON.parse(s.pointItem(s.item.id).fields).description).toBe('Par A');
  });

  it('MC13-K-2 (E18) : acceptation reçue après une modification locale : conflit présenté ; « garder celle du point » converge', async () => {
    const s = await setup();
    const p = await propose(s.a, s.alpha, s.item.id, { fields: { description: 'Proposée sur A' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow'); // B reçoit la proposition
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { priorite: 'haute' } });
    await s.a.call('proposals.accept', { id: p.id });
    await s.a.call('sync.syncNow');
    const run = await s.b.call('sync.syncNow');
    expect(run).toMatchObject({ receivedFailed: 1 });
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'same-field', entityId: s.item.id, fields: [{ key: 'fields.description', base: 'Base', mine: 'Base', theirs: 'Proposée sur A' }] });
    expect(c!.message).toMatch(/Proposition acceptée au point par Camille, non appliquée ici \(objet modifié sur ce poste depuis sa réception\)/);
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' });
    expect(await s.get(s.b, s.item.id)).toMatchObject({ fields: expect.objectContaining({ description: 'Proposée sur A', priorite: 'haute' }) });
    expect(JSON.parse(s.pointItem(s.item.id).fields)).toMatchObject({ description: 'Proposée sur A', priorite: 'haute' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 0 });
  });

  it('MC13-K-2 (E18c) : proposition sur deux clés, l’une changée ici : chaque divergence est présentée ; après arbitrage, B = point', async () => {
    const s = await setup();
    const p = await propose(s.a, s.alpha, s.item.id, { fields: { description: 'Par la proposition', priorite: 'basse' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { priorite: 'haute' } });
    await s.a.call('proposals.accept', { id: p.id });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const conflicts = await s.b.call('sync.conflicts');
    const keys = conflicts.flatMap((c) => c.fields.map((f) => f.key));
    expect(keys).toEqual(expect.arrayContaining(['fields.description', 'fields.priorite']));
    for (const c of conflicts) await s.b.call('sync.resolveConflict', { id: c.id, choice: 'theirs' });
    expect(JSON.parse(s.pointItem(s.item.id).fields)).toMatchObject({ description: 'Par la proposition', priorite: 'basse' });
    expect(await s.get(s.b, s.item.id)).toMatchObject({ fields: expect.objectContaining({ description: 'Par la proposition', priorite: 'basse' }) });
  });

  it('MC13-K-4 (E11c) : proposition de transition reçue après un conflit : appliquée ici', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, title: 'Décision (A)' });
    await s.b.call('items.update', { id: s.decision.id, rev: (await s.get(s.b, s.decision.id)).rev, title: 'Décision (B)' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.a, s.decision.id)).rev, to: 'abandonnee' });
    await s.a.call('proposals.accept', { id: p.id, note: 'Plus nécessaire' });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ receivedFailed: 0 });
    expect((await s.get(s.b, s.decision.id)).state).toBe('abandonnee');
  });

  it('MC13-K-4 : écriture de réalignement refusée pour une autre cause que le droit : erreur rendue, aucun rejeu sous un autre compte', async () => {
    const s = await setup();
    const c = await clash(s);
    // Valeur du point illisible ici (titre vide, refusé par la validation) : la première écriture échoue `VALIDATION`.
    s.b.requireSession().db.run('UPDATE sync_conflicts SET fields = ? WHERE id = ?', JSON.stringify([{ key: 'title', base: null, mine: 'Titre de B', theirs: '' }]), c.id);
    const before = s.b.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE entity_id = ?', s.item.id)!.n;
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B' });
    const after = s.b.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE entity_id = ?', s.item.id)!.n;
    // Erreur de la validation rendue telle quelle : jamais le repli (rejeu sous un autre compte) pour cette cause.
    const err = await s.b.call('sync.resolveConflict', { id: c.id, choice: 'theirs' }).then(() => null, (e: unknown) => e as { code: string; message: string });
    expect(err).toMatchObject({ code: 'VALIDATION' });
    expect(err!.message).not.toMatch(/Réalignement de ce poste impossible/);
    expect(s.b.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE entity_id = ?', s.item.id)!.n).toBe(after);
    expect(after).toBe(before + 1);
    expect((await s.b.call('sync.conflicts'))[0]).toMatchObject({ id: c.id, state: 'open' });
  });
});

describe('revue du moment C (MC14-K-1 à MC14-K-3, QA-07)', () => {
  const propose = async (x: BackendApp, projectId: string, itemId: string, payload: { title?: string; fields?: Record<string, string> }) =>
    x.call('proposals.create', { projectId, sourceKind: 'manual', kind: 'update', itemId, baseRev: (await x.call('items.get', { id: itemId })).rev, payload });
  const status = (x: BackendApp, id: string) => x.requireSession().db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', id)!.status;

  /** Scénario de QA-07 : B propose un titre, A le reçoit ; B modifie le titre hors ligne ; A accepte ; A puis B synchronisent. */
  const qa07 = async () => {
    const s = await setup();
    const p = await propose(s.b, s.alpha, s.item.id, { title: 'Titre proposé par Lou' });
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre local de Lou' });
    await s.a.call('proposals.accept', { id: p.id });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    return { s, p };
  };

  it('MC14-K-1 (QA07s) : un seul conflit pour le titre ; QA-07 : la proposition est « acceptée » sur B comme sur A et au point', async () => {
    const { s, p } = await qa07();
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: 'same-field', fields: [{ key: 'title', mine: 'Titre local de Lou', theirs: 'Titre proposé par Lou' }] });
    expect([status(s.a, p.id), status(s.b, p.id), status(s.p, p.id)]).toEqual(['accepted', 'accepted', 'accepted']);
    // L'écran ne peut plus inviter à rejeter : la proposition n'est plus en attente, un rejet est refusé.
    await expect(s.b.call('proposals.reject', { id: p.id })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('MC14-K-1 (QA07m) : « garder la mienne » puis synchronisations : aucun champ divergent, aucun conflit oublié', async () => {
    const { s } = await qa07();
    const [c] = await s.b.call('sync.conflicts');
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'mine' });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    const titles = [(await s.get(s.a, s.item.id)).title, (await s.get(s.b, s.item.id)).title, s.pointItem(s.item.id).title];
    expect(titles).toEqual(['Titre local de Lou', 'Titre local de Lou', 'Titre local de Lou']);
  });

  it('MC14-K-1 : deux conflits ouverts sur la même clé (données antérieures) : arbitrer l’un clôt l’autre, jamais en sens contraire', async () => {
    const { s } = await qa07();
    const [c] = await s.b.call('sync.conflicts');
    const db = s.b.requireSession().db;
    db.run(
      `INSERT INTO sync_conflicts (id, op_id, kind, message, entity_kind, entity_id, project_id, fields, account_id, detected_at) SELECT 'doublon', 'op-ancien', kind, message, entity_kind, entity_id, project_id, fields, NULL, detected_at FROM sync_conflicts WHERE id = ?`,
      c!.id,
    );
    expect(await s.b.call('sync.conflicts')).toHaveLength(2);
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'mine' });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect((await s.b.call('sync.conflicts', { state: 'resolved' })).map((x) => x.resolution)).toEqual(['mine', 'mine']);
  });

  it('MC14-K-1 (E18c) : proposition sur deux clés, l’une changée ici : aucune clé présentée deux fois', async () => {
    const s = await setup();
    const p = await propose(s.a, s.alpha, s.item.id, { fields: { description: 'Par la proposition', priorite: 'basse' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { priorite: 'haute' } });
    await s.a.call('proposals.accept', { id: p.id });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const keys = (await s.b.call('sync.conflicts')).flatMap((c) => c.fields.map((f) => f.key)).sort();
    expect(keys).toEqual(['fields.description', 'fields.priorite']);
  });

  it('QA-07 : rejet hors ligne sur B, acceptation au point : décision du point enregistrée et appliquée sur B, écart présenté', async () => {
    const s = await setup();
    const p = await propose(s.a, s.alpha, s.item.id, { fields: { description: 'Acceptée sur A' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.b.call('proposals.reject', { id: p.id, note: 'Non' });
    await s.a.call('proposals.accept', { id: p.id });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    expect([status(s.a, p.id), status(s.b, p.id), status(s.p, p.id)]).toEqual(['accepted', 'accepted', 'accepted']);
    expect((await s.get(s.b, s.item.id)).fields.description).toBe('Acceptée sur A');
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'proposal-decision', entityId: p.id, choices: ['acknowledge'], fields: [{ key: 'status', mine: 'rejected', theirs: 'accepted' }] });
    expect(await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'acknowledge' })).toMatchObject({ state: 'resolved' });
  });

  it('QA-07 (sens inverse) : rejet arrivé au point d’abord, acceptation hors ligne sur A : remise en attente puis décision du point ; valeurs présentées, A converge', async () => {
    const s = await setup();
    const p = await propose(s.a, s.alpha, s.item.id, { fields: { description: 'Acceptée sur A' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.b.call('proposals.reject', { id: p.id });
    await s.b.call('sync.syncNow');
    await s.a.call('proposals.accept', { id: p.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ refused: 1 });
    expect([status(s.a, p.id), status(s.p, p.id)]).toEqual(['rejected', 'rejected']);
    // Acceptation refusée : remise en attente (MC18-K-1, méthode de R), puis rejet du point reçu et rejoué ; l'effet
    // (valeurs acceptées ici) est présenté avec le motif du point.
    const history = s.a.requireSession().db.all<{ action: string }>(`SELECT action FROM events WHERE entity_id = ? ORDER BY seq`, p.id).map((e) => e.action);
    expect(history.slice(-2)).toEqual(['reset_from_point', 'rejected']);
    const conflicts = await s.a.call('sync.conflicts');
    expect(conflicts.map((c) => c.kind)).toEqual(['same-field']);
    const values = conflicts[0]!;
    expect(values.message).toMatch(/^Proposition déjà décidée au point/);
    expect(values.fields).toEqual([{ key: 'fields.description', base: 'Base', mine: 'Acceptée sur A', theirs: 'Base' }]);
    await s.a.call('sync.resolveConflict', { id: values.id, choice: 'theirs' });
    expect((await s.get(s.a, s.item.id)).fields.description).toBe('Base');
  });

  it('MC14-K-3 : acceptation avec modification (overrides) reçue sur un poste où l’objet a changé : valeur modifiée présentée', async () => {
    const s = await setup();
    const p = await propose(s.a, s.alpha, s.item.id, { fields: { description: 'Proposée' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { priorite: 'haute' } });
    await s.a.call('proposals.accept', { id: p.id, overrides: { fields: { description: 'Proposée, puis modifiée à l’acceptation' } } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    expect(c!.fields).toEqual([{ key: 'fields.description', base: 'Base', mine: 'Base', theirs: 'Proposée, puis modifiée à l’acceptation' }]);
  });

  it('MC14-K-3 (E17b, E17f) : après un refus sur l’objet, propositions en attente (modification) et de transition émises depuis B : appliquées au point', async () => {
    const s = await setup();
    for (const id of [s.item.id, s.decision.id]) {
      await s.a.call('items.update', { id, rev: (await s.get(s.a, id)).rev, title: `A ${id}` });
      await s.b.call('items.update', { id, rev: (await s.get(s.b, id)).rev, title: `B ${id}` });
    }
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const pending = await propose(s.b, s.alpha, s.item.id, { fields: { description: 'En attente, depuis B' } });
    const t = await s.b.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.b, s.decision.id)).rev, to: 'abandonnee' });
    await s.b.call('proposals.accept', { id: t.id, note: 'Plus nécessaire' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 0 });
    expect(s.pointItem(s.decision.id).state).toBe('abandonnee');
    expect(status(s.p, pending.id)).toBe('pending');
  });

  it('MC14-K-3 (E15b) : compte qui ne lit plus l’objet : conflit retiré avec le projet perdu ; l’arbitrage est introuvable', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B' });
    await s.a.call('access.unassign', { id: s.assignment.id });
    await s.a.call('sync.syncNow');
    // Portée de Lou vide → réalignement (L2-c) : le conflit du projet perdu part avec la copie ; aucun arbitrage
    // n'existe plus à prendre (« garder celle du point » et « prendre acte » sont tous deux introuvables).
    expect(await s.b.call('sync.syncNow')).toMatchObject({ realigned: true });
    await expect(s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(s.b.call('sync.resolveConflict', { id: c!.id, choice: 'acknowledge' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect(realignedReport(s.b).conflictsDropped).toBeGreaterThanOrEqual(1);
  }, REALIGN_TIMEOUT);
});

describe('revue du moment C (MC15-K-1 à MC15-K-8)', () => {
  const status = (x: BackendApp, id: string) => x.requireSession().db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', id)!.status;
  const proposeUpdate = async (x: BackendApp, projectId: string, itemId: string, payload: { title?: string; fields?: Record<string, string> }) =>
    x.call('proposals.create', { projectId, sourceKind: 'manual', kind: 'update', itemId, baseRev: (await x.call('items.get', { id: itemId })).rev, payload });

  it('MC15-K-1 (T3b) : même proposition acceptée hors ligne sur A et C avec des contenus différents : écart présenté sur C, C converge', async () => {
    const s = await setup();
    const { c } = await s.third();
    const p = await proposeUpdate(s.b, s.alpha, s.item.id, { fields: { description: 'Proposée par Lou' } });
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    await c.call('sync.syncNow');
    await s.a.call('proposals.accept', { id: p.id, overrides: { fields: { description: 'Version de Camille' } } });
    await c.call('proposals.accept', { id: p.id, overrides: { fields: { description: 'Version de Zoé' } } });
    await s.a.call('sync.syncNow');
    await c.call('sync.syncNow');
    // Refus au point présenté (MC16-K-6) : conflit mémorisé au journal du point, message des faits.
    const refusal = s.p.requireSession().db.get<{ message: string; conflict: string | null }>(`SELECT message, conflict FROM sync_authority_log WHERE status = 'refused' AND json_extract(op, '$.method') = 'proposals.accept'`)!;
    expect(refusal.message).toMatch(/^Proposition déjà décidée au point/);
    expect(JSON.parse(refusal.conflict!)).toMatchObject({ kind: 'same-field', fields: [{ key: 'fields.description', mine: 'Version de Zoé', theirs: 'Version de Camille' }] });
    const conflicts = await c.call('sync.conflicts');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: 'same-field', fields: [{ key: 'fields.description', mine: 'Version de Zoé', theirs: 'Version de Camille' }] });
    // Côté poste aussi (acceptation reçue, même décision) : message composé au regroupement.
    expect(conflicts[0]!.message).toMatch(/Proposition déjà décidée au point.* — Proposition acceptée au point par Camille, non appliquée ici \(acceptée aussi sur ce poste, avec un autre contenu ; remise en attente ici après le refus du point\)/);
    await c.call('sync.resolveConflict', { id: conflicts[0]!.id, choice: 'theirs' });
    expect((await c.call('items.get', { id: s.item.id })).fields.description).toBe('Version de Camille');
    expect(status(c, p.id)).toBe('accepted');
  });

  it('MC15-K-2 (RJ2t) : transition rejetée au point, acceptée hors ligne sur B : statut présenté et réalignable ; décision du point appliquée', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.a, s.decision.id)).rev, to: 'abandonnee' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('proposals.reject', { id: p.id });
    await s.a.call('sync.syncNow');
    await s.b.call('proposals.accept', { id: p.id, note: 'Plus nécessaire' });
    await s.b.call('sync.syncNow');
    expect(status(s.b, p.id)).toBe('rejected');
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((c) => c.kind)).toEqual(['transition-invalid']);
    const t = conflicts[0]!;
    expect(t).toMatchObject({ fields: [{ key: 'state', mine: 'abandonnee', theirs: 'a_instruire' }], message: expect.stringMatching(/Proposition déjà décidée au point/) });
    await s.b.call('sync.resolveConflict', { id: t.id, choice: 'theirs' });
    expect((await s.get(s.b, s.decision.id)).state).toBe('a_instruire');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 0 });
  });

  it('MC15-K-2 (RJ2c) : création rejetée au point, acceptée hors ligne sur B : objet créé ici seulement présenté, retirable', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Créée par proposition' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('proposals.reject', { id: p.id });
    await s.a.call('sync.syncNow');
    const created = (await s.b.call('proposals.accept', { id: p.id })).item;
    await s.b.call('sync.syncNow');
    expect(status(s.b, p.id)).toBe('rejected');
    const conflicts = await s.b.call('sync.conflicts');
    const only = conflicts.find((c) => c.fields.some((f) => f.key === 'exists'))!;
    expect(only).toMatchObject({ kind: 'deleted-modified', kindLabel: 'objet présent d’un seul côté', entityId: created.id, choices: ['theirs', 'acknowledge'], fields: [{ key: 'exists', mine: true, theirs: false }] });
    await s.b.call('sync.resolveConflict', { id: only.id, choice: 'theirs' });
    expect((await s.get(s.b, created.id)).deletedAt).not.toBeNull();
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 0 });
  });

  it('MC15-K-2 (T3e) : création acceptée hors ligne sur A et C : objet de C présenté (retirable) ; acceptation de A rejouée sur C', async () => {
    const s = await setup();
    const { c } = await s.third();
    const p = await s.b.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Créée deux fois' } });
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    await c.call('sync.syncNow');
    const onA = (await s.a.call('proposals.accept', { id: p.id })).item;
    const onC = (await c.call('proposals.accept', { id: p.id })).item;
    await s.a.call('sync.syncNow');
    await c.call('sync.syncNow');
    // Acceptation de C refusée : proposition remise en attente sur C (MC18-K-1), puis acceptation de A rejouée (objet de A
    // créé sur C) ; l'objet créé sur C seul est présenté, retirable.
    const exists = (await c.call('sync.conflicts')).filter((x) => x.fields.some((f) => f.key === 'exists'));
    expect(exists.map((x) => [x.entityId, x.choices])).toEqual([[onC.id, ['theirs', 'acknowledge']]]);
    expect((await c.call('items.get', { id: onA.id })).title).toBe('Créée deux fois');
    expect(status(c, p.id)).toBe('accepted');
  });

  it('MC16-K-8, MC17-K-4, MC18-K-4 : objet du point absent d’un poste (rejeu impossible) : dit tant qu’il manque, supprimé puis restauré au point', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Créée sur A' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.b.call('proposals.reject', { id: p.id });
    const onA = (await s.a.call('proposals.accept', { id: p.id })).item;
    await s.a.call('sync.syncNow');
    // Rejeu de l'acceptation rendu impossible sur B (déclencheur temporaire, comme l'essai K6 du relecteur).
    const db = s.b.requireSession().db;
    db.exec(`CREATE TEMP TRIGGER essai_sans_objet BEFORE INSERT ON items WHEN NEW.id = '${onA.id}' BEGIN SELECT RAISE(ABORT, 'essai : création impossible'); END;`);
    await s.b.call('sync.syncNow');
    db.exec('DROP TRIGGER essai_sans_objet;');
    expect(status(s.b, p.id)).toBe('accepted');
    const missing = (await s.b.call('sync.conflicts')).find((x) => x.entityId === onA.id)!;
    expect(missing).toMatchObject({ kindLabel: 'objet présent d’un seul côté', choices: ['acknowledge'] });
    await s.b.call('sync.resolveConflict', { id: missing.id, choice: 'acknowledge' });
    expect((await s.b.call('sync.syncNow')).message).toMatch(/1 objet(?:s|\(s\))? du point absent(?:s|\(s\))? de ce poste/);
    // Supprimé au point : plus compté absent (MC17-K-4).
    await s.a.call('items.delete', { id: onA.id, rev: (await s.get(s.a, onA.id)).rev });
    await s.a.call('sync.syncNow');
    const afterDelete = await s.b.call('sync.syncNow');
    expect(afterDelete).toMatchObject({ receivedFailed: 0 });
    expect(afterDelete.message).not.toMatch(/absent(?:s|\(s\))? de ce poste/);
    // Restauré ensuite au point : de nouveau compté absent tant qu'il manque (MC18-K-4).
    await s.a.call('items.restore', { id: onA.id, rev: (await s.get(s.a, onA.id)).rev });
    await s.a.call('sync.syncNow');
    expect((await s.b.call('sync.syncNow')).message).toMatch(/1 objet(?:s|\(s\))? du point absent(?:s|\(s\))? de ce poste/);
  });

  it('MC15-K-3 (QA07r) : valeur « au point » la plus récente après regroupement', async () => {
    const s = await setup();
    const p = await proposeUpdate(s.b, s.alpha, s.item.id, { title: 'Titre proposé par Lou' });
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre local de Lou' });
    await s.a.call('proposals.accept', { id: p.id });
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre A2' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.fields).toEqual([expect.objectContaining({ key: 'title', mine: 'Titre local de Lou', theirs: 'Titre A2' })]);
    // Message complété, jamais perdu au regroupement (MC15-K-5).
    expect(conflicts[0]!.message).toMatch(/aussi sur un autre poste/);
    expect(conflicts[0]!.message).toMatch(/Proposition acceptée au point par Camille/);
    // Carte cohérente (MC16-K-2) : le texte ajouté cite la valeur gardée, jamais la plus ancienne.
    expect(conflicts[0]!.message).toMatch(/Valeur(?:s|\(s\))? du point : title = « Titre A2 »/);
    expect(conflicts[0]!.message).not.toMatch(/Valeur(?:s|\(s\))? du point : title = « Titre proposé par Lou »/);
  });

  it('MC15-K-4, MC15-K-5 : décision reçue du point inscrite à l’historique ; textes de la décision', async () => {
    const s = await setup();
    const p = await proposeUpdate(s.a, s.alpha, s.item.id, { fields: { description: 'Acceptée sur A' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.b.call('proposals.reject', { id: p.id });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { priorite: 'haute' } });
    await s.a.call('proposals.accept', { id: p.id });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const row = s.b.requireSession().db.get<{ status: string; decision_mode: string; decision_operation: string | null }>('SELECT status, decision_mode, decision_operation FROM proposals WHERE id = ?', p.id)!;
    // Décision enregistrée par la méthode de R (K-15) : identifiant de l'opération du point (MC18-K-6).
    const pointOp = s.a.requireSession().db.get<{ id: string }>(`SELECT id FROM sync_ops WHERE method = 'proposals.accept'`)!.id;
    expect(row).toEqual({ status: 'accepted', decision_mode: 'human', decision_operation: pointOp });
    const events = s.b.requireSession().db.all<{ action: string; actor_name: string }>(`SELECT action, actor_name FROM events WHERE entity_id = ? ORDER BY seq`, p.id);
    expect(events.at(-1)).toEqual({ action: 'accepted', actor_name: 'Camille — décision reçue du point' });
    const decision = (await s.b.call('sync.conflicts')).find((c) => c.kind === 'proposal-decision')!;
    // Message du refus du point complété par celui de la décision reçue (jamais perdu au regroupement).
    expect(decision.message).toMatch(/^Proposition déjà décidée au point/);
    expect(decision.message).toMatch(/Décision de l’équipe : proposition acceptée au point par Camille/);
    expect(decision.message).toMatch(/La décision de l’équipe est appliquée ici\./);
  });

  it('MC15-K-8 : arbitrer un conflit ne clôt pas celui d’un autre compte du poste', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de A' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de B' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    const db = s.b.requireSession().db;
    db.run(`INSERT INTO sync_conflicts (id, op_id, kind, message, entity_kind, entity_id, project_id, fields, account_id, detected_at) SELECT 'autre-compte', 'op-autre', kind, message, entity_kind, entity_id, project_id, fields, ?, detected_at FROM sync_conflicts WHERE id = ?`, s.camille.id, c!.id);
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' });
    expect(db.get<{ state: string }>(`SELECT state FROM sync_conflicts WHERE id = 'autre-compte'`)!.state).toBe('open');
  });
});

describe('revue du moment C (MC16-K-1, MC16-K-4)', () => {
  it('MC16-K-1 (FB1) : droit retiré pendant une acceptation hors ligne : refus « droit retiré » au code et au message exacts', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'update', itemId: s.item.id, baseRev: (await s.get(s.a, s.item.id)).rev, payload: { fields: { description: 'Proposée' } } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('access.unassign', { id: s.assignment.id });
    const reader = await s.a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await s.a.call('access.assign', { accountId: s.lou.id, roleId: reader.id, scope: { kind: 'project', projectId: s.alpha } });
    await s.a.call('sync.syncNow');
    await s.b.call('proposals.accept', { id: p.id });
    await s.b.call('sync.syncNow');
    const log = s.p.requireSession().db.get<{ code: string; message: string }>(`SELECT code, message FROM sync_authority_log WHERE status = 'refused' AND json_extract(op, '$.method') = 'proposals.accept'`)!;
    expect(log.code).toBe('FORBIDDEN');
    expect(log.message).not.toMatch(/déjà décidée/);
    expect(log.message).toMatch(/n’a pas la permission/);
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((c) => c.kind)).toContain('right-removed');
    // Conflit composé depuis la proposition (MC17-K-1) : sorte d'objet et projet exacts.
    expect(conflicts.find((c) => c.kind === 'right-removed')).toMatchObject({ entityKind: 'proposal', entityId: p.id, projectId: s.alpha });
    expect(conflicts.find((c) => c.kind === 'right-removed')!.message).not.toMatch(/déjà décidée/);
  });

  it('MC16-K-1 : proposition périmée au point (en attente) : refus d’origine gardé, jamais « déjà décidée »', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'update', itemId: s.item.id, baseRev: (await s.get(s.a, s.item.id)).rev, payload: { fields: { description: 'Proposée' } } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, fields: { priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    await s.b.call('proposals.accept', { id: p.id });
    await s.b.call('sync.syncNow');
    const log = s.p.requireSession().db.get<{ code: string; message: string }>(`SELECT code, message FROM sync_authority_log WHERE status = 'refused' AND json_extract(op, '$.method') = 'proposals.accept'`)!;
    expect(log.code).toBe('CONFLICT');
    expect(log.message).toMatch(/périmée/);
    expect(log.message).not.toMatch(/déjà décidée/);
    // Effet de l'acceptation hors ligne présenté (MC17-K-2) : valeur acceptée ici contre valeur du point.
    const values = (await s.b.call('sync.conflicts')).find((c) => c.kind === 'same-field')!;
    expect(values.fields).toEqual([expect.objectContaining({ key: 'fields.description', mine: 'Proposée', theirs: 'Base' })]);
    await s.b.call('sync.resolveConflict', { id: values.id, choice: 'theirs' });
    expect((await s.get(s.b, s.item.id)).fields.description).toBe('Base');
  });

  it('MC16-K-1 : seul un refus `CONFLICT` d’une proposition déjà décidée est reformulé (transition bloquée, droit retiré : jamais)', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.a, s.decision.id)).rev, to: 'abandonnee' });
    await s.a.call('proposals.reject', { id: p.id });
    await s.a.call('sync.syncNow');
    const auth = s.authority as unknown as { decidedProposalConflict(op: unknown, code: string): unknown };
    const op = { method: 'proposals.accept', params: { id: p.id }, createdIds: [] };
    expect(auth.decidedProposalConflict(op, 'TRANSITION_BLOCKED')).toBeNull();
    // Droit retiré : effet présenté (MC19-K-2), jamais reformulé « déjà décidée ».
    expect(auth.decidedProposalConflict(op, 'FORBIDDEN')).toMatchObject({ decided: false });
    expect(auth.decidedProposalConflict(op, 'CONFLICT')).toMatchObject({ decided: true, conflict: { kind: 'transition-invalid' } });
  });

  it('MC16-K-4 (RJ2t-wf) : retour au statut du point interdit par le workflow : message exact, « prendre acte » possible', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.a, s.decision.id)).rev, to: 'abandonnee' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('proposals.reject', { id: p.id });
    await s.a.call('items.update', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, fields: { decideur: 'Camille', date_decision: '2026-10-01' } });
    await s.a.call('items.transition', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, to: 'prise', comment: 'Décidé' });
    await s.a.call('sync.syncNow');
    await s.b.call('proposals.accept', { id: p.id, note: 'Plus nécessaire' });
    await s.b.call('sync.syncNow');
    const t = (await s.b.call('sync.conflicts')).find((c) => c.kind === 'transition-invalid')!;
    expect(t.fields).toEqual([expect.objectContaining({ key: 'state', theirs: 'prise' })]);
    await expect(s.b.call('sync.resolveConflict', { id: t.id, choice: 'theirs' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Les statuts du type ne permettent pas de revenir ici au statut du point/) });
    expect(await s.b.call('sync.resolveConflict', { id: t.id, choice: 'acknowledge' })).toMatchObject({ state: 'resolved' });
  });
});

describe('revue du moment C (MC17-K-1, MC17-K-3)', () => {
  it('MC17-K-1 (TB1) : acceptation hors ligne d’une transition bloquée au point : statut réel présenté ; « garder celle du point » jamais un « ok » sans effet', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.a, s.decision.id)).rev, to: 'abandonnee' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    // Workflow différent au point (migration de méthode simulée) : l'objet y est « prise », même révision.
    s.p.requireSession().db.run(`UPDATE items SET state = 'prise' WHERE id = ?`, s.decision.id);
    await s.b.call('proposals.accept', { id: p.id, note: 'Plus nécessaire' });
    await s.b.call('sync.syncNow');
    const log = s.p.requireSession().db.get<{ code: string }>(`SELECT code FROM sync_authority_log WHERE status = 'refused' AND json_extract(op, '$.method') = 'proposals.accept'`)!;
    expect(log.code).toBe('TRANSITION_BLOCKED');
    const t = (await s.b.call('sync.conflicts')).find((c) => c.kind === 'transition-invalid')!;
    expect(t).toMatchObject({ entityKind: 'item', entityId: s.decision.id, projectId: s.alpha, fields: [{ key: 'state', mine: 'abandonnee', theirs: 'prise' }] });
    // Retour à « prise » interdit ici par le workflow : refus exact, conflit gardé ouvert ; « prendre acte » possible.
    await expect(s.b.call('sync.resolveConflict', { id: t.id, choice: 'theirs' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Les statuts du type ne permettent pas de revenir ici au statut du point/) });
    expect((await s.b.call('sync.conflicts')).map((c) => c.id)).toContain(t.id);
    // « Garder la mienne » : ce poste est déjà au statut, le point n'admet pas ce passage : message des faits (MC18-K-3).
    await expect(s.b.call('sync.resolveConflict', { id: t.id, choice: 'mine' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Ce poste est déjà au statut « Abandonnée », mais le point n’admet pas ce passage depuis « Prise » : Le passage de « Prise » à « Abandonnée » n’est pas prévu par les statuts du type\./) });
    // Proposition remise en attente sur B (MC18-K-1) : même statut qu'au point.
    expect(s.b.requireSession().db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', p.id)!.status).toBe('pending');
    expect(await s.b.call('sync.resolveConflict', { id: t.id, choice: 'acknowledge' })).toMatchObject({ state: 'resolved' });
    // Écart de statut non réalignable : dit à chaque synchronisation tant qu'il dure, même après « prendre acte ».
    const next = await s.b.call('sync.syncNow');
    expect(next).toMatchObject({ sent: 0 });
    expect(next.message).toMatch(/1 objet(?:s|\(s\))? au statut différent de celui du point/);
  });

  it('MC17-K-3 : réponse du point mal formée (conflit d’une sorte connue) : cause dite, jamais « Synchronisation interrompue. » seule', async () => {
    const s = await setup();
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Par B' });
    const up = new URL((await s.b.call('sync.status')).point!.url);
    const relay = createServer((req, res) => {
      const u = httpRequest({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
        if (req.method === 'POST' && req.url === '/v1/ops') {
          const chunks: Buffer[] = [];
          r.on('data', (c: Buffer) => chunks.push(c));
          r.on('end', () => {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { results: Record<string, unknown>[] };
            body.results = body.results.map((x) => ({ ...x, status: 'refused', code: 'CONFLICT', message: 'Refusée.', conflict: { kind: 'same-field', entityKind: 'item' } }));
            const out = Buffer.from(JSON.stringify(body));
            res.writeHead(200, { 'content-type': 'application/json', 'content-length': String(out.length) });
            res.end(out);
          });
          return;
        }
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
      });
      req.pipe(u);
    });
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    try {
      await s.b.call('access.selectAccount', { accountId: s.camille.id });
      await s.b.call('sync.movePoint', { url: `http://127.0.0.1:${(relay.address() as AddressInfo).port}` });
      await s.b.call('access.selectAccount', { accountId: s.lou.id });
      const run = await s.b.call('sync.syncNow');
      expect(run.ok).toBe(false);
      expect(run.message).toMatch(/^Réponse du point illisible à l’envoi \(results\.0/);
      expect(run.message).toMatch(/versions différentes du point et de ce poste/);
    } finally {
      relay.closeAllConnections?.();
      await new Promise<void>((r) => relay.close(() => r()));
    }
  });
});

describe('revue du moment C (MC18-K-1, MC18-K-2, MC18-K-5)', () => {
  it('MC18-K-5 (STALEs) : acceptation hors ligne d’une proposition périmée dont les valeurs sont déjà au point : aucun conflit, proposition remise en attente', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'update', itemId: s.item.id, baseRev: (await s.get(s.a, s.item.id)).rev, payload: { fields: { description: 'Proposée' } } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, fields: { description: 'Proposée', priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    await s.b.call('proposals.accept', { id: p.id });
    const run = await s.b.call('sync.syncNow');
    expect(run).toMatchObject({ refused: 1 });
    expect(run.message).toMatch(/1 proposition(?:s|\(s\))? acceptée(?:s|\(s\))? ici, refusée(?:s|\(s\))? par le point : remise(?:s|\(s\))? en attente sur ce poste/);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect(s.b.requireSession().db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', p.id)!.status).toBe('pending');
    // Les écritures de la remise en attente ne repartent jamais vers le point.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 0 });
    expect(s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)!.n).toBe(0);
  });

  it('MC18-K-2 : réponse illisible à la réception : article exact', async () => {
    const s = await setup();
    const up = new URL((await s.b.call('sync.status')).point!.url);
    const relay = createServer((req, res) => {
      const u = httpRequest({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
        if (req.method === 'GET' && (req.url ?? '').startsWith('/v1/ops')) {
          r.resume();
          r.on('end', () => {
            const out = Buffer.from(JSON.stringify({ ops: 'illisible', last: 0 }));
            res.writeHead(200, { 'content-type': 'application/json', 'content-length': String(out.length) });
            res.end(out);
          });
          return;
        }
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
      });
      req.pipe(u);
    });
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    try {
      await s.b.call('access.selectAccount', { accountId: s.camille.id });
      await s.b.call('sync.movePoint', { url: `http://127.0.0.1:${(relay.address() as AddressInfo).port}` });
      await s.b.call('access.selectAccount', { accountId: s.lou.id });
      expect((await s.b.call('sync.syncNow')).message).toMatch(/^Réponse du point illisible à la réception \(/);
    } finally {
      relay.closeAllConnections?.();
      await new Promise<void>((r) => relay.close(() => r()));
    }
  });
});

describe('revue du moment C (MC19-K-1 à MC19-K-5)', () => {
  const status = (x: BackendApp, id: string) => x.requireSession().db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', id)!.status;
  const proposeUpdate = async (x: BackendApp, projectId: string, itemId: string, fields: Record<string, string>) =>
    x.call('proposals.create', { projectId, sourceKind: 'manual', kind: 'update', itemId, baseRev: (await x.call('items.get', { id: itemId })).rev, payload: { fields } });
  /** Lou passe en lecture seule sur Alpha (au point et sur A). */
  const readOnly = async (s: Awaited<ReturnType<typeof setup>>) => {
    await s.a.call('access.unassign', { id: s.assignment.id });
    const reader = await s.a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await s.a.call('access.assign', { accountId: s.lou.id, roleId: reader.id, scope: { kind: 'project', projectId: s.alpha } });
    await s.a.call('sync.syncNow');
  };

  it('MC19-K-1 (R2o) : poste partagé — acceptation de Zoé envoyée après la réception de la même décision du point : jamais remise en attente', async () => {
    const s = await setup();
    const { zoe } = await s.third();
    const p = await proposeUpdate(s.a, s.alpha, s.item.id, { description: 'Proposée' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    // Sur B, Zoé accepte : son opération attend son jeton (poste inscrit sous Lou).
    await s.b.call('access.selectAccount', { accountId: zoe.id });
    await s.b.call('proposals.accept', { id: p.id });
    // Camille accepte au point ; B reçoit (même statut : opération du point portée ici, rien remplacé).
    await s.a.call('proposals.accept', { id: p.id });
    await s.a.call('sync.syncNow');
    await s.b.call('access.selectAccount', { accountId: s.lou.id });
    await s.b.call('sync.syncNow');
    expect(s.b.requireSession().db.get<{ decision_operation: string | null }>('SELECT decision_operation FROM proposals WHERE id = ?', p.id)!.decision_operation).not.toBeNull();
    // Jeton de Zoé posé, poste réinscrit, opération renvoyée : refusée par le point, la proposition reste acceptée.
    await s.b.call('access.selectAccount', { accountId: zoe.id });
    await s.b.call('sync.setToken', { token: (await s.a.call('sync.issueAccountToken', { accountId: zoe.id, bootstrapToken: BOOT })).token });
    await s.b.call('sync.register', { confirm: true });
    const opId = s.b.requireSession().db.get<{ id: string }>(`SELECT id FROM sync_ops WHERE method = 'proposals.accept'`)!.id;
    const run = await s.b.call('sync.syncNow', { resend: [opId] });
    expect(run.message).not.toMatch(/remise(?:s|\(s\))? en attente/);
    expect([status(s.a, p.id), status(s.p, p.id), status(s.b, p.id)]).toEqual(['accepted', 'accepted', 'accepted']);
  });

  it('MC19-K-2 (FB1xs) : droit retiré, modification acceptée hors ligne : effet présenté (valeurs) et motif ; jamais silencieux après un rejet au point', async () => {
    const s = await setup();
    const p = await proposeUpdate(s.a, s.alpha, s.item.id, { description: 'Proposée sur A' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await readOnly(s);
    await s.b.call('proposals.accept', { id: p.id });
    await s.b.call('sync.syncNow');
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((c) => c.kind).sort()).toEqual(['right-removed', 'same-field']);
    expect(conflicts.find((c) => c.kind === 'same-field')!.fields).toEqual([expect.objectContaining({ key: 'fields.description', mine: 'Proposée sur A', theirs: 'Base' })]);
    await s.a.call('proposals.reject', { id: p.id });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    expect(status(s.b, p.id)).toBe('rejected');
    // L'écart des valeurs reste présenté tant qu'il n'est pas arbitré.
    expect((await s.b.call('sync.conflicts')).map((c) => c.kind)).toContain('same-field');
    expect((await s.get(s.b, s.item.id)).fields.description).toBe('Proposée sur A');
  });

  it('MC19-K-2 (FB1cs) : droit retiré, création acceptée hors ligne : objet créé ici seul présenté et retirable', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Proposée par Camille' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await readOnly(s);
    const onB = (await s.b.call('proposals.accept', { id: p.id })).item;
    await s.b.call('sync.syncNow');
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.find((c) => c.entityId === onB.id)).toMatchObject({ kindLabel: 'objet présent d’un seul côté', choices: ['theirs', 'acknowledge'] });
    expect(conflicts.map((c) => c.kind)).toContain('right-removed');
  });

  it('MC19-K-3 (GAP2) : écart de statut pris en acte, puis le point rejoint ce poste : l’alerte s’éteint', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.a, s.decision.id)).rev, to: 'abandonnee' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('proposals.reject', { id: p.id });
    await s.a.call('items.update', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, fields: { decideur: 'Camille', date_decision: '2026-10-01' } });
    await s.a.call('items.transition', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, to: 'prise', comment: 'Décidé' });
    await s.a.call('sync.syncNow');
    await s.b.call('proposals.accept', { id: p.id, note: 'Plus nécessaire' });
    await s.b.call('sync.syncNow');
    for (const c of await s.b.call('sync.conflicts')) await s.b.call('sync.resolveConflict', { id: c.id, choice: 'acknowledge' });
    expect((await s.b.call('sync.syncNow')).message).toMatch(/1 objet(?:s|\(s\))? au statut différent de celui du point/);
    // Le point rejoint ce poste (rouvert puis abandonné sur A).
    await s.a.call('items.transition', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, to: 'a_instruire', comment: 'Rouvert' });
    await s.a.call('items.transition', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, to: 'abandonnee', comment: 'Abandonnée finalement' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    expect(s.pointItem(s.decision.id).state).toBe('abandonnee');
    expect((await s.b.call('sync.syncNow')).message).not.toMatch(/statut différent de celui du point/);
  });

  it('MC19-K-4 (K3n) : « garder la mienne » d’un statut déjà atteint ici : passage envoyé au point avec le commentaire exigé', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.a, s.decision.id)).rev, to: 'abandonnee' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('items.update', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, title: 'Choisir le prestataire (A)' });
    await s.a.call('sync.syncNow');
    await s.b.call('proposals.accept', { id: p.id, note: 'Plus nécessaire' });
    await s.b.call('sync.syncNow');
    const t = (await s.b.call('sync.conflicts')).find((c) => c.kind === 'transition-invalid')!;
    expect(t.fields).toEqual([expect.objectContaining({ key: 'state', mine: 'abandonnee', theirs: 'a_instruire' })]);
    await s.b.call('sync.resolveConflict', { id: t.id, choice: 'mine' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 1, refused: 0 });
    expect(s.pointItem(s.decision.id).state).toBe('abandonnee');
  });

  it('MC19-K-5 : décision d’une opération du point déjà enregistrée, retraitée (reprise) : rien d’ajouté', async () => {
    const s = await setup();
    const p = await proposeUpdate(s.b, s.alpha, s.item.id, { description: 'Proposée par Lou' });
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, fields: { priorite: 'haute' } });
    await s.a.call('proposals.accept', { id: p.id });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const before = (await s.b.call('sync.conflicts')).map((c) => c.message);
    const row = s.p.requireSession().db.get<{ op: string; seq: number }>(`SELECT op, seq FROM sync_authority_log WHERE json_extract(op, '$.method') = 'proposals.accept'`)!;
    const svc = s.b.requireSession().service<{ alignReceivedDecision(op: unknown, first: unknown): Promise<unknown> }>('sync', () => {
      throw new Error('service sync absent');
    });
    await svc.alignReceivedDecision({ ...(JSON.parse(row.op) as object), seq: row.seq }, { ok: false, error: { code: 'CONFLICT', message: 'Proposition périmée' } });
    expect((await s.b.call('sync.conflicts')).map((c) => c.message)).toEqual(before);
  });
});

describe('revue du moment C (MC21-K-3, MC21-K-7)', () => {
  it('MC21-K-3 (KS1) : refus pour une condition non remplie : « garder la mienne » refusé avec les faits, rien renvoyé', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, fields: { decideur: 'Camille', date_decision: '2026-10-01' } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.b.call('items.transition', { id: s.decision.id, rev: (await s.get(s.b, s.decision.id)).rev, to: 'prise', comment: 'Décidée' });
    await s.a.call('items.update', { id: s.decision.id, rev: (await s.get(s.a, s.decision.id)).rev, fields: { decideur: null } });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const t = (await s.b.call('sync.conflicts')).find((c) => c.kind === 'transition-invalid')!;
    expect(t.fields).toEqual([expect.objectContaining({ key: 'state', mine: 'prise', theirs: 'a_instruire' })]);
    await expect(s.b.call('sync.resolveConflict', { id: t.id, choice: 'mine' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/Ce poste est déjà au statut « Prise », mais le point n’admet pas ce passage depuis « À instruire » : Le champ « Décideur » doit être renseigné\./),
    });
    expect((await s.b.call('sync.conflicts')).map((c) => c.id)).toContain(t.id);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ sent: 0, refused: 0 });
  });

  it('MC21-K-7 (KS3) : proposition de transition acceptée au point, non appliquée ici : libellés des statuts dans le message', async () => {
    const s = await setup();
    const p = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'transition', itemId: s.decision.id, baseRev: (await s.get(s.a, s.decision.id)).rev, to: 'abandonnee' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.b.call('items.update', { id: s.decision.id, rev: (await s.get(s.b, s.decision.id)).rev, title: 'Modifiée sur B' });
    await s.a.call('proposals.accept', { id: p.id, note: 'Plus nécessaire' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const t = (await s.b.call('sync.conflicts')).find((c) => c.kind === 'transition-invalid')!;
    expect(t.message).toMatch(/Statut du point : Abandonnée ; statut ici : À instruire/);
  });
});

describe('EC-56 (K-16, revue EC56-1) : auteur distinct au réalignement, compte emprunté lu au journal de réception', () => {
  const READ = { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } } as const;
  /** Lecture seule sur Alpha pour un compte (attribution d'écriture retirée). */
  const demote = async (s: Awaited<ReturnType<typeof setup>>, accountId: string, assignmentId: string) => {
    await s.a.call('access.unassign', { id: assignmentId });
    const reader = (await s.a.call('access.roles')).find((r) => r.name === 'Lecture seule EC-56') ?? (await s.a.call('access.createRole', { name: 'Lecture seule EC-56', permissions: [READ] }));
    await s.a.call('access.assign', { accountId, roleId: reader.id, scope: { kind: 'project', projectId: s.alpha } });
  };
  const lastEvent = (x: BackendApp, entityId: string) =>
    x.requireSession().db.get<{ actor_id: string; actor_name: string; entity_kind: string; data: string | null }>(`SELECT actor_id, actor_name, entity_kind, data FROM events WHERE entity_id = ? ORDER BY seq DESC LIMIT 1`, entityId)!;

  it('E15f (revue EC56-1, essai E6) : deux arbitres successifs sans droit sur le même objet et le même poste : les deux réalignent, chacun inscrit comme auteur', async () => {
    const s = await setup();
    const { c, zoe } = await s.third();
    const zoeAssignment = (await s.a.call('access.assignments')).find((x) => x.accountId === zoe.id)!;
    // Max, second compte du poste C (lecture et écriture sur Alpha), puis lecture seule.
    const max = await s.a.call('access.createAccount', { name: 'Max' });
    const writer = (await s.a.call('access.roles')).find((r) => r.name === 'Lecture et écriture')!;
    const maxAssignment = await s.a.call('access.assign', { accountId: max.id, roleId: writer.id, scope: { kind: 'project', projectId: s.alpha } });
    await s.a.call('sync.syncNow');
    await c.call('sync.syncNow');
    // Conflit de Zoé (titre), puis conflit de Max (description), sur le même objet.
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de Camille' });
    // Comme E15 : un second champ changé ici seulement, que la réception ne réaligne pas (« garder celle du point » écrit).
    await c.call('items.update', { id: s.item.id, rev: (await s.get(c, s.item.id)).rev, title: 'Titre de Zoé', fields: { priorite: 'haute' } });
    await s.a.call('sync.syncNow');
    await c.call('sync.syncNow');
    // Le poste C passe au jeton de Max (seules les opérations du compte du jeton sont envoyées) : réinscription confirmée.
    await c.call('access.selectAccount', { accountId: max.id });
    await c.call('sync.setToken', { token: (await s.a.call('sync.issueAccountToken', { accountId: max.id, bootstrapToken: BOOT })).token });
    await c.call('sync.register', { confirm: true });
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, fields: { description: 'Description de Camille' } });
    await c.call('items.update', { id: s.item.id, rev: (await s.get(c, s.item.id)).rev, fields: { description: 'Description de Max', responsable: 'Max' } });
    await s.a.call('sync.syncNow');
    await c.call('sync.syncNow');
    const maxConflict = (await c.call('sync.conflicts'))[0]!;
    await c.call('access.selectAccount', { accountId: zoe.id });
    const zoeConflict = (await c.call('sync.conflicts'))[0]!;
    expect([zoeConflict, maxConflict].every(Boolean)).toBe(true);
    await demote(s, zoe.id, zoeAssignment.id);
    await demote(s, max.id, maxAssignment.id);
    await s.a.call('sync.syncNow');
    await c.call('sync.syncNow');
    expect(await c.call('sync.resolveConflict', { id: zoeConflict.id, choice: 'theirs' })).toMatchObject({ state: 'resolved', resolution: 'theirs' });
    expect(lastEvent(c, s.item.id)).toMatchObject({ actor_id: zoe.id, actor_name: 'Zoé — réalignement sur le point (sans droit d’écriture)' });
    await c.call('access.selectAccount', { accountId: max.id });
    // Revue EC56-1 : le second arbitre n'emprunte jamais le premier (sans droit) ; le compte emprunté est l'auteur de la
    // dernière opération reçue du point sur l'objet (Camille).
    expect(await c.call('sync.resolveConflict', { id: maxConflict.id, choice: 'theirs' })).toMatchObject({ state: 'resolved', resolution: 'theirs' });
    expect(lastEvent(c, s.item.id)).toMatchObject({ actor_id: max.id, actor_name: 'Max — réalignement sur le point (sans droit d’écriture)' });
    const after = await s.get(c, s.item.id);
    expect(after).toMatchObject({ title: 'Titre de Camille', fields: expect.objectContaining({ description: 'Description de Camille', priorite: 'normale' }) });
    expect(after.fields.responsable ?? null).toBeNull();
    // Réalignements jamais envoyés (MC31-K-7).
    expect(await c.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 0 });
  });

  it('MC31-K-2 (essai E3) : le compte emprunté est l’auteur de la **dernière** opération reçue : dernier sans droit, plus ancien avec droit → refus qui nomme le dernier', async () => {
    const s = await setup();
    const { c, zoe } = await s.third();
    const zoeAssignment = (await s.a.call('access.assignments')).find((x) => x.accountId === zoe.id)!;
    // Camille (A), puis Zoé (C) écrivent l'objet au point ; Lou (B) l'a changé hors ligne.
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de Camille' });
    await s.a.call('sync.syncNow');
    await c.call('sync.syncNow');
    await c.call('items.update', { id: s.item.id, rev: (await s.get(c, s.item.id)).rev, fields: { description: 'Description de Zoé' } });
    await c.call('sync.syncNow');
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de Lou', fields: { priorite: 'haute' } });
    await s.b.call('sync.syncNow');
    const conflict = (await s.b.call('sync.conflicts'))[0]!;
    // Lou et Zoé perdent l'écriture ; Camille la garde.
    await demote(s, s.lou.id, s.assignment.id);
    await demote(s, zoe.id, zoeAssignment.id);
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await expect(s.b.call('sync.resolveConflict', { id: conflict.id, choice: 'theirs' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/« Zoé »/) });
  });

  it('MC31-K-1 : le journal de réception reste propre au poste (absent de l’état initial d’un nouveau point et d’un poste qui le rejoint)', async () => {
    const s = await setup();
    await s.a.call('items.update', { id: s.item.id, rev: (await s.get(s.a, s.item.id)).rev, title: 'Titre de Camille' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const rows = (x: BackendApp) => x.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_received_entities')!.n;
    expect(rows(s.b)).toBeGreaterThan(0);
    // Archive du poste B → nouveau point → poste qui le rejoint : aucune ligne du journal de B.
    const archive = join(root, 'archive-de-B.zip');
    await s.b.call('access.selectAccount', { accountId: s.camille.id });
    await s.b.call('backup.create', { destination: archive });
    const q = app('Nouveau-point');
    await openPointWorkspace(q, join(root, 'nouveau-point'), archive);
    expect(rows(q)).toBe(0);
    const other = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(q, join(root, 'nouveau-point')) });
    await new Promise<void>((r) => other.listen(0, '127.0.0.1', () => r()));
    try {
      const url = `http://127.0.0.1:${(other.address() as AddressInfo).port}`;
      const d = app('Poste-D');
      // Le nouveau point a ses propres jetons : jeton émis par lui pour Lou.
      const qToken = (await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId: s.lou.id }) })).json()) as { token: string };
      await d.call('sync.join', { url, profile: 'poste', token: qToken.token, directory: join(root, 'espaces', 'D') });
      expect(rows(d)).toBe(0);
    } finally {
      other.closeAllConnections?.();
      await new Promise<void>((r) => other.close(() => r()));
    }
  });

  it('trace d’un refus pendant le réalignement : auteur inscrit = arbitre, compte contrôlé dans `data.accountId`', async () => {
    const s = await setup();
    const { c, zoe } = await s.third();
    const zoeAssignment = (await s.a.call('access.assignments')).find((x) => x.accountId === zoe.id)!;
    // Valeur du point écrite par Zoé (poste C) ; conflit de Lou (poste B).
    await c.call('items.update', { id: s.item.id, rev: (await s.get(c, s.item.id)).rev, title: 'Titre de Zoé' });
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Titre de Lou', fields: { priorite: 'haute' } });
    await c.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const conflict = (await s.b.call('sync.conflicts'))[0]!;
    // Lou et Zoé perdent tous deux l'écriture : le rejeu emprunte Zoé, refusée.
    await demote(s, s.lou.id, s.assignment.id);
    await demote(s, zoe.id, zoeAssignment.id);
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    // MC31-K-7 : code et message exacts du refus.
    await expect(s.b.call('sync.resolveConflict', { id: conflict.id, choice: 'theirs' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Zoé.*prenez acte/s) });
    const denial = s.b.requireSession().db.get<{ actor_id: string; data: string }>(`SELECT actor_id, data FROM events WHERE action = 'access.denied' ORDER BY seq DESC LIMIT 1`)!;
    expect(denial.actor_id).toBe(s.lou.id);
    expect(JSON.parse(denial.data)).toMatchObject({ accountId: zoe.id, capability: 'items.update' });
  });
});
