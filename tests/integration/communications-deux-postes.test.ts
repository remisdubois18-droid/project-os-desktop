/**
 * COM-1b — les communications suivent le compte entre postes (RC-7, décision de coordination). Chaîne réelle « poste →
 * point → poste » (applications backend réelles, `PointAuthority` + serveur HTTP en boucle locale), forme de
 * `sync-capacites-equipe.test.ts`. Table `communications`, portée projet.
 * - D1 : création, copie d'un standard, modification et archivage sur A vus sur B, sans « Rejeu divergent » ni échec de
 *   réception, trois espaces identiques (empreintes des tables répliquées, heure et auteur compris) ; B modifie, A reçoit ;
 * - D2 : droits — un compte en Lecture ne crée ni ne modifie (refus sur son poste, rien au journal, refus au point en
 *   envoi direct) ; sa lecture reste permise ;
 * - D3 : portée projet — un compte qui ne lit qu'Alpha ne reçoit jamais les communications de Beta ;
 * - D4 : les opérations captées portent l'identifiant imposé de la communication créée.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { formatHlc } from '../../src/core/sync/hlc';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;
const RO = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] as const;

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

/** Horloge des espaces avancée entre deux comparaisons (voir `sync-capacites-equipe.test.ts`, limite préexistante). */
const clock = { at: Date.now() };
const app = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });

/** Poste A (Camille), projets Alpha et Beta, point ouvert sur son archive, B joint sous Lou (lecture et écriture). */
async function chain() {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const ann = await a.call('access.createAccount', { name: 'Ann' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  const ro = await a.call('access.createRole', { name: 'Lecture', permissions: [...RO] });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: bob.id, roleId: ro.id, scope: { kind: 'project', projectId: alpha } });
  await a.call('access.assign', { accountId: ann.id, roleId: ro.id, scope: { kind: 'workspace' } });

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

  const join_ = async (name: string, accountId: string) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const x = app(name);
    const joined = await x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return { x, token, node: joined.node };
  };
  const b = (await join_('B', lou.id)).x;
  return { url, a, b, p, alpha, beta, camille, lou, bob, ann, join: join_ };
}

const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
/** Espaces identiques : empreintes de chaque poste à copie entière comparées à celles du point. */
function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
  clock.at += 1000;
}
const rows = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; project_id: string; title: string; body: string; standard_key: string | null; archived_at: string | null; rev: number; updated_by: string }>(
    'SELECT id, project_id, title, body, standard_key, archived_at, rev, updated_by FROM communications ORDER BY id',
  );

describe('COM-1b — communications répliquées entre postes (RC-7)', () => {
  it('D1 + D4 : création, copie d’un standard, modification, archivage — A vers B puis B vers A, sans rejeu divergent', async () => {
    const s = await chain();
    identical(s.p, s.a, s.b);

    const mine = await s.a.call('communications.create', { projectId: s.alpha, title: 'Ma relance', subject: 'Relance {{projet}}', body: 'Bonjour {{responsable}}' });
    const copy = await s.a.call('communications.copyStandard', { projectId: s.alpha, standardKey: 'escalade' });
    // D4 : identifiants créés notés dans l'opération, rejoués à l'identique.
    const created = s.a.requireSession().db.all<{ method: string; created_ids: string; state: string }>(`SELECT method, created_ids, state FROM sync_ops WHERE method LIKE 'communications.%' ORDER BY local_seq`);
    expect(created.map((r) => [r.method, JSON.parse(r.created_ids), r.state])).toEqual([
      ['communications.create', [mine.id], 'pending'],
      ['communications.copyStandard', [copy.id], 'pending'],
    ]);
    const edited = await s.a.call('communications.update', { projectId: s.alpha, id: copy.id, title: 'Escalade au comité', subject: copy.subject, body: copy.body + '\nPS', rev: copy.rev });
    await s.a.call('communications.archive', { projectId: s.alpha, id: mine.id, archived: true });
    expect(s.a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE method LIKE 'communications.%' AND state = 'local'`)!.n).toBe(0);

    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 4, refused: 0 });
    identical(s.p, s.a);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 4, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE error LIKE '%Rejeu divergent%'`)?.n ?? 0).toBe(0);

    // B voit exactement les mêmes communications (identifiant, contenu, révision, archivage, auteur).
    expect(rows(s.b)).toEqual(rows(s.a));
    expect(rows(s.b).find((r) => r.id === copy.id)).toMatchObject({ title: 'Escalade au comité', standard_key: 'escalade', rev: edited.rev, updated_by: 'Camille' });
    expect(rows(s.b).find((r) => r.id === mine.id)?.archived_at).not.toBeNull();
    expect((await s.b.call('communications.list', { projectId: s.alpha })).map((c) => c.id)).toEqual([copy.id]);
    // Historique du projet reproduit sur B.
    const actions = (x: BackendApp) => x.requireSession().db.all<{ action: string }>(`SELECT action FROM events WHERE entity_kind = 'communication' ORDER BY seq`).map((e) => e.action);
    expect(actions(s.b)).toEqual(['communications.created', 'communications.created', 'communications.updated', 'communications.archived']);

    // B (Lou) modifie et restaure : A reçoit.
    const onB = (await s.b.call('communications.list', { projectId: s.alpha, includeArchived: true })).find((c) => c.id === mine.id)!;
    await s.b.call('communications.archive', { projectId: s.alpha, id: mine.id, archived: false });
    await s.b.call('communications.update', { projectId: s.alpha, id: mine.id, title: 'Relance de Lou', subject: onB.subject, body: onB.body, rev: onB.rev + 1 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    identical(s.p, s.b);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 2, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(rows(s.a).find((r) => r.id === mine.id)).toMatchObject({ title: 'Relance de Lou', archived_at: null, updated_by: 'Lou' });
  });

  it('D2 : un compte en Lecture lit mais ne crée ni ne modifie — refus sur son poste, rien au journal, refus au point', async () => {
    const s = await chain();
    const seed = await s.a.call('communications.create', { projectId: s.alpha, title: 'Point', subject: 'S', body: 'B' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    const ann = await s.join('C', s.ann.id);
    expect((await ann.x.call('communications.list', { projectId: s.alpha })).map((c) => c.id)).toEqual([seed.id]);

    await expect(ann.x.call('communications.create', { projectId: s.alpha, title: 'X', subject: 'S', body: 'B' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(ann.x.call('communications.update', { projectId: s.alpha, id: seed.id, title: 'Y', subject: 'S', body: 'B' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(ann.x.call('communications.archive', { projectId: s.alpha, id: seed.id, archived: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(ann.x.call('communications.copyStandard', { projectId: s.alpha, standardKey: 'avancement' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ann.x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE method LIKE 'communications.%'`)!.n).toBe(0);

    // Envoi direct au point sous le jeton et le nœud d'Ann : refusé, rien d'appliqué.
    const forged = (n: number, method: string, params: Record<string, unknown>, createdIds: string[] = []) => ({
      id: `01990000-0000-7000-8000-0000000d0a${n}0`,
      method,
      params,
      createdIds,
      baseRevs: {},
      accountId: s.ann.id,
      accountName: 'Ann',
      hlc: formatHlc({ wall: Date.now(), counter: n, node: ann.node }),
      at: new Date().toISOString(),
      node: ann.node,
    });
    const res = await fetch(`${s.url}/v1/ops`, {
      method: 'POST',
      headers: { authorization: `Bearer ${ann.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        node: ann.node,
        ops: [
          forged(1, 'communications.create', { projectId: s.alpha, title: 'X', subject: 'S', body: 'B' }, ['01990000-0000-7000-8000-0000000d0b01']),
          forged(2, 'communications.update', { projectId: s.alpha, id: seed.id, title: 'Y', subject: 'S', body: 'B' }),
        ],
      }),
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { results: unknown[] }).results).toEqual([expect.objectContaining({ status: 'refused', code: 'FORBIDDEN' }), expect.objectContaining({ status: 'refused', code: 'FORBIDDEN' })]);
    expect(rows(s.p)).toEqual(rows(s.a));
    expect(rows(s.p)[0]!.title).toBe('Point');
  });

  it('D3 : portée projet — un compte qui ne lit qu’Alpha ne reçoit jamais les communications de Beta', async () => {
    const s = await chain();
    const inAlpha = await s.a.call('communications.create', { projectId: s.alpha, title: 'Alpha', subject: 'S', body: 'B' });
    const inBeta = await s.a.call('communications.create', { projectId: s.beta, title: 'Beta', subject: 'S', body: 'B' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2 });
    const bob = (await s.join('D', s.bob.id)).x;
    expect(rows(bob).map((r) => r.id)).toEqual([inAlpha.id]);
    expect(rows(bob).some((r) => r.id === inBeta.id)).toBe(false);
    // Tirage : une modification de Beta n'arrive pas chez Bob, celle d'Alpha oui ; Lou (lit tout) reçoit les deux.
    await s.a.call('communications.update', { projectId: s.beta, id: inBeta.id, title: 'Beta 2', subject: 'S', body: 'B' });
    await s.a.call('communications.update', { projectId: s.alpha, id: inAlpha.id, title: 'Alpha 2', subject: 'S', body: 'B' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2 });
    expect(await bob.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(rows(bob).map((r) => r.title)).toEqual(['Alpha 2']);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(rows(s.b).map((r) => r.title).sort()).toEqual(['Alpha 2', 'Beta 2']);
    identical(s.p, s.a, s.b);
  });
});
