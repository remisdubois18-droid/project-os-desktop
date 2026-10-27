/**
 * Mission 3 de K (C3, points 1 à 3) : deux instances de l'application et un point en test automatisé (critères du
 * moment A des missions 3, §3) : inscription (nœud attribué par le point, gardé dans le coffre) ; poste qui rejoint
 * l'espace par l'état du point ; modifications croisées ; coupure réseau et reprise ; droit retiré pendant un travail
 * hors ligne (opération refusée, conservée, présentée) ; idempotence ; journal « écrit localement, non synchronisé » ;
 * jetons jamais dans l'espace ; révocation.
 */
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { PosError } from '../../src/core/contracts/errors';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let root: string;
let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env.cleanup();
});

/** Coffre en mémoire qui peut devenir illisible (trousseau changé : lecture `INTERNAL`). */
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

async function listen(authority: PointAuthority, port = 0): Promise<number> {
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  // Connexions gardées plus longtemps que la réutilisation par le poste (tests sous charge, revue LK4-5).
  server!.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(port, '127.0.0.1', () => r()));
  return (server!.address() as AddressInfo).port;
}

async function stop(): Promise<void> {
  if (!server) return;
  server.closeAllConnections?.();
  await new Promise<void>((r) => server!.close(() => r()));
  server = null;
}

describe('C3 : deux postes et un point', () => {
  it('inscription, rejoindre, modifications croisées, coupure, reprise, droit retiré hors ligne, idempotence, révocation', async () => {
    env = testEnv();
    root = env.root;
    // Poste A (origine) : espace d'équipe, projet, compte de Lou (lecture et écriture sur Alpha).
    const a = app('Camille');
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
    const assignment = await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    // Avant l'inscription : aucune capture (rien dans le journal).
    expect((await a.call('sync.journal')).entries).toEqual([]);
    expect(await a.call('sync.node')).toMatchObject({ state: 'not-registered', node: null });

    // Point : état initial = archive de sauvegarde de l'espace de A (ADR-K6, K-11 (a)).
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    const authority = new PointAuthority(p, pointDir);
    const port = await listen(authority);
    const url = `http://127.0.0.1:${port}`;

    // A : jeton de son compte émis par le premier administrateur, inscription.
    await a.call('sync.configure', { url, profile: 'poste' });
    const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
    expect(tokA.accountId).toBe(camille.id);
    await a.call('sync.setToken', { token: tokA.token });
    const statusA = await a.call('sync.register');
    expect(statusA.node).toMatchObject({ state: 'registered' });
    const nodeA = statusA.node.node!;
    const tokLou = await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });

    // B rejoint l'espace par l'état du point, puis choisit le compte de Lou.
    const b = app('Lou-poste');
    const dirB = join(root, 'espaces', 'B');
    const joined = await b.call('sync.join', { url, profile: 'poste', token: tokLou.token, directory: dirB });
    expect(joined.seq).toBe(0);
    expect(joined.node).not.toBe(nodeA);
    await b.call('access.selectAccount', { accountId: lou.id });
    expect((await b.call('projects.list')).map((x) => x.name)).toEqual(['Alpha']);

    // Modifications croisées.
    const itemA = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action de Camille' });
    const itemB = await b.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action de Lou' });
    expect((await a.call('sync.journal')).counts.pending).toBe(1);
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, received: 0 });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, received: 1 });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, received: 1 });
    // Les opérations reçues et rejouées n'entrent jamais dans le journal du poste qui les reçoit (jamais renvoyées).
    for (const x of [a, b]) {
      const j = await x.call('sync.journal');
      expect(j.counts.pending).toBe(0);
      expect(j.entries).toEqual([]);
      expect(j.received.applied).toBe(1);
    }
    expect(b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE account_id = ?`, camille.id)!.n).toBe(0);
    const titles = async (x: BackendApp) => (await x.call('items.list', { projectId: alpha.id })).map((i) => `${i.id}:${i.title}`).sort();
    expect(await titles(a)).toEqual(await titles(b));
    expect(await titles(a)).toEqual([`${itemA.id}:Action de Camille`, `${itemB.id}:Action de Lou`].sort());
    // Rejeu sous le compte auteur : sur A, l'objet de Lou est écrit au nom de Lou.
    const events = await a.call('history.list', { entityId: itemB.id, limit: 10 });
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.actorName === 'Lou' && e.actorId === lou.id)).toBe(true);

    // Coupure réseau : l'opération reste en attente, rien n'est perdu ; reprise sur le même point.
    await stop();
    const itemC = await b.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Pendant la coupure' });
    const cut = await b.call('sync.syncNow');
    expect(cut.ok).toBe(false);
    expect(cut.message).toMatch(/injoignable/);
    expect((await b.call('sync.journal')).counts.pending).toBe(1);
    await listen(authority, port);
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    expect((await a.call('items.get', { id: itemC.id })).title).toBe('Pendant la coupure');

    // Droit retiré pendant un travail hors ligne : B (Lou) écrit sans synchroniser ; A retire le rôle de Lou.
    const itemD = await b.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Hors ligne' });
    await a.call('access.unassign', { id: assignment.id });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    const offline = await b.call('sync.syncNow');
    expect(offline).toMatchObject({ ok: true, sent: 0, refused: 1, received: 1, realigned: true });
    const jB = await b.call('sync.journal');
    const refusedD = jB.entries.find((e) => e.id !== undefined && e.state === 'refused')!;
    expect(refusedD).toMatchObject({ method: 'items.create', accountName: 'Lou', error: { code: 'FORBIDDEN' } });
    expect(refusedD.stateLabel).toMatch(/refusée par le point/);
    // Jamais parvenue à A ; la portée de Lou étant vide, la copie de B est réalignée (R-48, L2-c) : Alpha et
    // l'objet refusé quittent la copie — le refus reste au journal (présenté, limite C3).
    expect(b.requireSession().db.get('SELECT 1 AS x FROM items WHERE id = ?', itemD.id)).toBeUndefined();
    expect(b.requireSession().db.get('SELECT 1 AS x FROM projects WHERE id = ?', alpha.id)).toBeUndefined();
    await expect(a.call('items.get', { id: itemD.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Lou n'a plus aucun droit sur l'espace réaligné : écriture toujours refusée.
    await expect(b.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Refusée' })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Idempotence (P31-10) : une opération déjà appliquée, renvoyée (réponse perdue), n'est jamais rejouée.
    const sB = b.requireSession();
    sB.db.run(`UPDATE sync_ops SET state = 'pending' WHERE id = (SELECT id FROM sync_ops WHERE state = 'applied' ORDER BY local_seq LIMIT 1)`);
    const before = (await a.call('items.list', { projectId: alpha.id })).length;
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, received: 0 });
    expect((await a.call('items.list', { projectId: alpha.id })).length).toBe(before);

    // Le point refuse une opération d'un autre compte que celui du jeton (envoi direct, hors du client) ; rien n'est appliqué.
    const forged = {
      node: joined.node,
      ops: [{ id: '01990000-0000-7000-8000-00000000f00d', method: 'items.create', params: { projectId: alpha.id, typeKey: 'action', title: 'Au nom de Camille' }, createdIds: ['01990000-0000-7000-8000-00000000f00e'], baseRevs: {}, accountId: camille.id, accountName: 'Camille', hlc: '1:0:x', at: new Date().toISOString(), node: joined.node }],
    };
    const res = await fetch(`${url}/v1/ops`, { method: 'POST', headers: { authorization: `Bearer ${tokLou.token}`, 'content-type': 'application/json' }, body: JSON.stringify(forged) });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { results: unknown[] }).results).toEqual([expect.objectContaining({ status: 'refused', code: 'FORBIDDEN' })]);
    await expect(a.call('items.get', { id: '01990000-0000-7000-8000-00000000f00e' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(p.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM items WHERE id = '01990000-0000-7000-8000-00000000f00e'`)!.n).toBe(0);

    // Révocation du jeton de Lou par le premier administrateur (depuis A) : le point refuse B ; la file est gardée.
    expect(await a.call('sync.revokeAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).toEqual({ accountId: lou.id, revoked: true });
    const revoked = await b.call('sync.syncNow');
    expect(revoked.ok).toBe(false);
    expect(revoked.message).toMatch(/Jeton refusé/);
    // Un compte sans droit d'administration n'émet ni ne révoque de jeton (précision d'accès).
    await expect(b.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Jetons jamais dans l'espace, l'historique ni la sauvegarde ; nœud lu seulement dans le coffre (A3L-2).
    for (const [x, dir] of [
      [a, dirA],
      [b, dirB],
      [p, join(pointDir, 'espace')],
    ] as const) {
      x.requireSession().db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      const bytes = readFileSync(join(dir, 'workspace.sqlite'));
      for (const t of [BOOT, tokA.token, tokLou.token]) expect(bytes.includes(Buffer.from(t))).toBe(false);
    }
    await a.call('sync.forget');
    expect(await a.call('sync.node')).toMatchObject({ state: 'not-registered', node: null });
    expect(a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops WHERE node = ?', nodeA)!.n).toBeGreaterThan(0);

  });
});

describe('journal d’opérations d’un poste inscrit (point 1)', () => {
  it('écrit localement, non synchronisé ; poste arrêté pendant un appel ; refus et choix du compte jamais journalisés ; retour au mode individuel refusé', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const dirA = join(root, 'espaces', 'A');
    await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lecteur = await a.call('access.createAccount', { name: 'Léo' });
    const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: lecteur.id, roleId: lecture.id, scope: { kind: 'workspace' } });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    const port = await listen(new PointAuthority(p, join(root, 'point')));
    await a.call('sync.configure', { url: `http://127.0.0.1:${port}`, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');

    // Méthode déclarée non synchronisée par son module : écrite ici, présentée « non synchronisée ».
    // (`meetings.*` est déclaré depuis le lot L4.4, `portfolio.*` depuis la tranche T6, `documents` depuis DOC-1a, et ses
    // modèles depuis DOC-2 : `documents.addFromLibrary` est désormais captée ; le témoin est l'enregistrement d'une
    // correspondance d'import, que le module d'import déclare non synchronisée.)
    await a.call('imports.mappings.save', { projectId: alpha.id, typeKey: 'action', name: 'Témoin', entries: [{ header: 'Titre', target: 'title' }] });
    let j = await a.call('sync.journal');
    expect(j.entries).toEqual([
      expect.objectContaining({ method: 'imports.mappings.save', state: 'local', reason: 'declared', stateLabel: 'écrite localement, non synchronisée', reasonLabel: 'méthode déclarée non synchronisée par son module' }),
    ]);

    // Choix du compte (poste) et refus (trace hors opération) : jamais dans le journal.
    await a.call('access.selectAccount', { accountId: lecteur.id });
    await expect(a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Refusée' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await a.call('access.selectAccount', { accountId: camille.id });
    j = await a.call('sync.journal');
    expect(j.entries.map((e) => e.method)).toEqual(['imports.mappings.save']);
    expect(j.counts.pending).toBe(0);

    // Retour au mode individuel refusé tant que le poste est inscrit.
    await expect(a.call('access.disableTeam', { reason: 'Essai' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('inscrit au point') });

    // Poste arrêté pendant un appel (opération restée ouverte) : interrompue à la réouverture, jamais envoyée.
    a.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, account_id, account_name, at, state, transactions, updated_at) VALUES ('01990000-0000-7000-8000-00000000abcd', 'items.create', '{}', ?, 'Camille', '2026-09-29T00:00:00Z', 'open', 1, '2026-09-29T00:00:00Z')`,
      camille.id,
    );
    await a.call('workspace.close');
    await a.call('workspace.open', { directory: dirA });
    j = await a.call('sync.journal');
    expect(j.entries.find((e) => e.id === '01990000-0000-7000-8000-00000000abcd')).toMatchObject({ state: 'interrupted', reason: 'stopped', reasonLabel: 'poste arrêté pendant l’appel' });
    const run = await a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0 });
  });
});

describe('point en processus séparé (mode autorité, `main.ts`)', () => {
  it('premier démarrage depuis l’archive ; état « testé sur serveur simulé » ; jeton de compte et inscription ; archive absente : sortie 2', async () => {
    const { buildSync } = await import('esbuild');
    const { spawn } = await import('node:child_process');
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const script = join(root, 'point.cjs');
    buildSync({ entryPoints: [join(process.cwd(), 'src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
    const start = (env: Record<string, string>) =>
      new Promise<{ port: number | null; code: number | null; out: string; kill: () => void }>((done) => {
        const child = spawn(process.execPath, [script], { env: { PATH: process.env.PATH ?? '', POS_SYNC_TOKEN: BOOT, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        const on = (d: Buffer) => {
          out += String(d);
          const m = /LISTENING (\d+)/.exec(out);
          if (m) done({ port: Number(m[1]), code: null, out, kill: () => child.kill('SIGKILL') });
        };
        child.stdout!.on('data', on);
        child.stderr!.on('data', on);
        child.on('exit', (code) => done({ port: null, code, out, kill: () => undefined }));
      });
    const missing = await start({ POS_SYNC_DATA: join(root, 'point-sans-archive') });
    expect(missing.code).toBe(2);
    expect(missing.out).toMatch(/archive de sauvegarde de l’espace d’équipe est exigée/);
    const point = await start({ POS_SYNC_DATA: join(root, 'point'), POS_SYNC_ARCHIVE: archive });
    try {
      expect(point.port).toBeGreaterThan(0);
      const url = `http://127.0.0.1:${point.port}`;
      const health = await fetch(`${url}/v1/health`, { headers: { authorization: `Bearer ${BOOT}` } });
      expect(await health.json()).toMatchObject({ protocol: 'project-os-sync/2', state: 'simulated' });
      await a.call('sync.configure', { url, profile: 'poste' });
      const tok = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
      await a.call('sync.setToken', { token: tok.token });
      expect((await a.call('sync.register')).node).toMatchObject({ state: 'registered' });
      await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
      expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
      // Le jeton d'amorçage n'envoie pas d'opérations (réservé aux jetons de compte).
      const r = await fetch(`${url}/v1/ops?after=0`, { headers: { authorization: `Bearer ${BOOT}` } });
      expect(r.status).toBe(403);
    } finally {
      point.kill();
    }
  });
});

describe('coffre illisible après l’inscription (ADR-K6 point 2, K-11 (b))', () => {
  it('poste traité comme non inscrit ; file conservée, non envoyée ; aucun nœud déduit de l’espace', async () => {
    env = testEnv();
    root = env.root;
    const vault = new FlakySecrets();
    const a = app('Camille', vault);
    const dirA = join(root, 'espaces', 'A');
    await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    const port = await listen(new PointAuthority(p, join(root, 'point')));
    await a.call('sync.configure', { url: `http://127.0.0.1:${port}`, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'En attente' });
    expect((await a.call('sync.journal')).counts.pending).toBe(1);

    vault.unreadable = true;
    await a.call('workspace.close');
    await a.call('workspace.open', { directory: dirA });
    expect(await a.call('sync.node')).toEqual({ state: 'unreadable', node: null, since: null, tokenAccountId: null });
    const run = await a.call('sync.syncNow');
    expect(run.ok).toBe(false);
    expect(run.message).toMatch(/Coffre du poste illisible/);
    // File conservée, non envoyée ; une nouvelle écriture n'est pas journalisée (poste non inscrit).
    await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Pendant la panne du coffre' });
    const j = await a.call('sync.journal');
    expect(j.counts.pending).toBe(1);
    expect(p.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_authority_log`)!.n).toBe(0);
  });
});
