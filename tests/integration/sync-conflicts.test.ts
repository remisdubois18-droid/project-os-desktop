/**
 * Conflits de synchronisation (C4, ADR-K9 ; tableau de `docs/conception/COLLABORATION.md` §6) : deux postes (A :
 * Camille, B : Lou) et un point réels, en processus, travail hors ligne simulé par l'ordre des synchronisations.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let root: string;
const apps: BackendApp[] = [];
let server: Server | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of apps.splice(0)) a.dispose();
  rmSync(root, { recursive: true, force: true });
});

function app(name: string): BackendApp {
  const a = new BackendApp({ settingsDir: join(root, `reglages-${name}`), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
  apps.push(a);
  return a;
}

async function setup() {
  root = mkdtempSync(join(tmpdir(), 'pos-c4-'));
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
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(root, 'point')) });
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
  return { a, b, p, alpha, item, decision, camille, lou, assignment, get, pointItem };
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
    expect(c).toMatchObject({ kind: 'same-field', entityId: s.item.id, state: 'open', choices: ['mine', 'theirs', 'manual'], fields: [{ key: 'fields.description', base: 'Base', mine: 'Version de B', theirs: 'Version de A' }] });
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

  it('même champ, « garder celle du point » : rien à écrire ; « saisir » : valeur choisie envoyée', async () => {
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
    expect(c).toMatchObject({ kind: 'transition-invalid', fields: [{ key: 'state', base: 'a_instruire', mine: 'abandonnee', theirs: 'abandonnee' }], choices: ['mine', 'theirs'] });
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
    expect(c).toMatchObject({ kind: 'deleted-modified', choices: ['mine', 'theirs'] });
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

  it('droit retiré pendant un travail hors ligne : opération refusée, conservée, présentée (« garder celle du point » seulement)', async () => {
    const s = await setup();
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Par Lou hors ligne' });
    await s.a.call('access.unassign', { id: s.assignment.id });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ refused: 1 });
    const [c] = await s.b.call('sync.conflicts');
    expect(c).toMatchObject({ kind: 'right-removed', choices: ['acknowledge'] });
    await expect(s.b.call('sync.resolveConflict', { id: c!.id, choice: 'mine' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Choix « mine » non offert/) });
    expect((await s.b.call('sync.journal')).entries.find((e) => e.state === 'refused')).toBeTruthy();
  });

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

  it('MC10-K-4 (K4) : droit retiré et code en double : jamais « garder celle du point » (rien à réaligner) ; « prendre acte » tracé', async () => {
    const s = await setup();
    await s.b.call('items.update', { id: s.item.id, rev: (await s.get(s.b, s.item.id)).rev, title: 'Par Lou hors ligne' });
    await s.a.call('access.unassign', { id: s.assignment.id });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const [c] = await s.b.call('sync.conflicts');
    await expect(s.b.call('sync.resolveConflict', { id: c!.id, choice: 'theirs' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Choix « theirs » non offert/) });
    expect(await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'acknowledge' })).toMatchObject({ state: 'resolved', resolution: 'acknowledge', resolvedBy: 'Lou' });
  });
});
