/**
 * Tranche S3 de `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (chantier COLLAB-S3-REFERENCES ; UC-42, UC-19) : une
 * référence de base capturée en équipe porte l'instantané **tel que l'auteur l'a vu** (`baselines.capture` se journalise
 * sous `baselines.apply`, rejeu seul) ; aucun poste ne le recalcule sur son propre état (A5). Chaîne réelle « poste →
 * point → poste » (forme de `sync-reunions-conflits.test.ts`). Gardes : appel direct refusé, instantané forgé ou trop gros
 * refusé avant toute écriture, rejeu idempotent, copie réduite (F5), droit de capture inchangé, mode individuel inchangé.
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
import { dispatcherOf } from '../helpers/backend-internals';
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

const clock = { at: Date.now() };

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
}

/** Poste A seul (espace individuel) : projets Gamma et Alpha, `bulk` objets de plus dans Gamma (écriture directe). */
async function workspaceOf(bulk = 0) {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const gamma = (await a.call('projects.create', { name: 'Gamma', methodKey: 'builtin.phases' })).id;
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.phases' })).id;
  const livrable = await a.call('items.create', { projectId: gamma, typeKey: 'livrable', title: 'Étude', fields: { echeance: '2026-11-10' } });
  await a.call('items.create', { projectId: alpha, typeKey: 'livrable', title: 'Cahier des charges' });
  if (bulk) {
    const db = a.requireSession().db;
    const at = new Date(clock.at).toISOString();
    db.transaction(() => {
      for (let i = 0; i < bulk; i++) {
        db.run(
          `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'livrable', ?, ?, ?, NULL, '{}', ?, 'Camille', ?, 'Camille')`,
          `01900000-0000-7000-8000-${String(i).padStart(12, '0')}`,
          gamma,
          `BULK-${i}`,
          1000 + i,
          `Objet ${i}`,
          at,
          at,
        );
      }
    });
  }
  return { a, gamma, alpha, livrable, root };
}

/**
 * Poste A (Camille), projet Gamma de la méthode par phases (jalons, livrables, demandes de changement), comptes Lou
 * (lecture et écriture, poste B), Bob (lecture seule), Tia (écriture d'Alpha mais lecture des seules actions : copie
 * partielle). `bulk` : objets ajoutés à Gamma avant le passage en équipe (écriture directe, essai de taille).
 */
async function chain(opts: { bulk?: number } = {}) {
  const { a, gamma, alpha, livrable, root } = await workspaceOf(opts.bulk);
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const tia = await a.call('access.createAccount', { name: 'Tia' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  const ro = await a.call('access.createRole', { name: 'Lecture', permissions: [...RO] });
  const partiel = await a.call('access.createRole', {
    name: 'Écriture sans lecture entière',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'livrable', projectId: alpha } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: bob.id, roleId: ro.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: tia.id, roleId: partiel.id, scope: { kind: 'workspace' } });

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
  const joinAs = async (name: string, accountId: string) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const x = app(name);
    const joined = await x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return { x, token, node: joined.node };
  };
  const b = (await joinAs('B', lou.id)).x;
  return { a, b, p, url, root, gamma, alpha, livrable, camille, lou, bob, tia, joinAs };
}

const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
  clock.at += 1000;
}
const rows = (x: BackendApp, projectId: string) =>
  x.requireSession().db.all<{ id: string; number: number; label: string; change_id: string | null; captured_by: string; snapshot: string }>('SELECT id, number, label, change_id, captured_by, snapshot FROM project_baselines WHERE project_id = ? ORDER BY number', projectId);
const snapshotOf = (x: BackendApp, projectId: string, n = 1) => JSON.parse(rows(x, projectId).find((r) => r.number === n)!.snapshot) as { methodVersion: string; items: { title: string }[]; milestones: { phaseKey: string; plannedEnd: string | null }[]; budget: unknown };
const journal = (x: BackendApp) => x.requireSession().db.all<{ method: string; state: string }>("SELECT method, state FROM sync_ops WHERE method LIKE 'baselines.%' ORDER BY local_seq");

/** Instantané valable (forme exacte de ce que la capture calcule) pour les essais d'opérations forgées. */
const validSnapshot = () => ({ methodVersion: '1.0.0', items: [], milestones: [], budget: null });

describe('S3 — référence de base : instantané porté (A5)', () => {
  it('capture sur A pendant qu’un jalon et un objet sont écrits sur B avant réception : même instantané partout, celui que l’auteur a vu', async () => {
    const s = await chain();
    await s.a.call('baselines.capture', { projectId: s.gamma, label: 'Référence initiale' });
    // L'opération est journalisée sous `baselines.apply` (rejeu seul), jamais sous `baselines.capture`.
    expect(journal(s.a)).toEqual([{ method: 'baselines.apply', state: 'pending' }]);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('phases.plan', { projectId: s.gamma, phaseKey: 'cadrage', plannedEnd: '2026-11-16' });
    await s.b.call('items.create', { projectId: s.gamma, typeKey: 'livrable', title: 'Ajouté par Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0, received: 1, receivedFailed: 0 });
    await s.a.call('sync.syncNow');
    const seen = snapshotOf(s.a, s.gamma);
    expect(seen.items.map((i) => i.title)).toEqual(['Étude']);
    expect(seen.milestones.find((m) => m.phaseKey === 'cadrage')?.plannedEnd ?? null).toBeNull();
    for (const x of [s.p, s.b]) expect(snapshotOf(x, s.gamma)).toEqual(seen);
    identical(s.p, s.a, s.b);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    // La comparaison sur B montre bien l'objet et le jalon ajoutés depuis la référence.
    const [ref] = await s.b.call('baselines.list', { projectId: s.gamma });
    const cmp = await s.b.call('baselines.compare', { projectId: s.gamma, baselineId: ref!.id });
    expect(cmp.added.map((i) => i.title)).toEqual(['Ajouté par Lou']);
  });

  it('capture sur B, reçue par A : mêmes lignes, même auteur, même numéro', async () => {
    const s = await chain();
    await s.b.call('baselines.capture', { projectId: s.gamma, label: 'Depuis B' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(rows(s.a, s.gamma).map((r) => [r.number, r.label, r.captured_by])).toEqual([[1, 'Depuis B', 'Lou']]);
  });

  it('référence liée à une demande de changement approuvée : changeId porté et reçu', async () => {
    const s = await chain();
    const c = await s.a.call('items.create', { projectId: s.gamma, typeKey: 'changement', title: 'Report de l’étude', fields: { justification: 'Données en retard', impact_delai: 14 } });
    const c1 = await s.a.call('items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
    await s.a.call('items.transition', { id: c.id, rev: c1.rev, to: 'approuvee', comment: 'OK' });
    await s.a.call('baselines.capture', { projectId: s.gamma, label: 'Initiale' });
    await s.a.call('baselines.capture', { projectId: s.gamma, label: 'Après report', changeId: c.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(rows(s.b, s.gamma).map((r) => [r.number, r.change_id])).toEqual([
      [1, null],
      [2, c.id],
    ]);
    // La règle d'origine tient toujours à l'appel : une même demande ne fonde qu'une référence.
    await expect(s.a.call('baselines.capture', { projectId: s.gamma, label: 'Doublon', changeId: c.id })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('mode individuel : comportement actuel (référence écrite, comparaison, aucune borne de partage)', async () => {
    const s = await workspaceOf(3);
    const b = await s.a.call('baselines.capture', { projectId: s.gamma, label: 'Seul' });
    expect(b).toMatchObject({ number: 1, itemCount: 4, capturedBy: expect.any(String) });
    expect((await s.a.call('baselines.compare', { projectId: s.gamma, baselineId: b.id })).changed).toEqual([]);
    expect(snapshotOf(s.a, s.gamma).items).toHaveLength(4);
  });
});

describe('S3 — gardes de `baselines.apply`', () => {
  it('appel direct refusé (FORBIDDEN), même avec des paramètres valables : rien n’est écrit', async () => {
    const s = await chain();
    await expect(s.a.call('baselines.apply', { projectId: s.gamma, label: 'Directe', snapshot: validSnapshot() } as never)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.b.call('baselines.apply', { projectId: s.gamma, label: 'Directe', snapshot: validSnapshot() } as never)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(rows(s.a, s.gamma)).toEqual([]);
    expect(journal(s.a)).toEqual([]);
  });

  /** Opération forgée envoyée directement au point sous le jeton et le nœud d'un compte (hors du client). */
  async function envoyer(s: Awaited<ReturnType<typeof chain>>, who: { token: string; node: string }, accountId: string, accountName: string, n: number, params: unknown, opId?: string) {
    const res = await fetch(`${s.url}/v1/ops`, {
      method: 'POST',
      headers: { authorization: `Bearer ${who.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        node: who.node,
        ops: [
          {
            id: opId ?? `01990000-0000-7000-8000-0000000b0a${n}0`,
            method: 'baselines.apply',
            params,
            createdIds: ['01990000-0000-7000-8000-0000000b1a00'],
            baseRevs: {},
            accountId,
            accountName,
            hlc: formatHlc({ wall: Date.now(), counter: n, node: who.node }),
            at: new Date().toISOString(),
            node: who.node,
          },
        ],
      }),
    });
    expect(res.status).toBe(200);
    return ((await res.json()) as { results: { status: string; code?: string; message?: string }[] }).results;
  }

  it('instantané forgé (clé en trop, forme hors schéma) : refusé au point, rien d’écrit', async () => {
    const s = await chain();
    const lou = await s.joinAs('L', s.lou.id);
    const base = { projectId: s.gamma, label: 'Forgée' };
    const cases: unknown[] = [
      { ...base, snapshot: { ...validSnapshot(), pirate: true } },
      { ...base, snapshot: { ...validSnapshot(), items: [{ id: 'x', ref: 'R', typeKey: 'livrable', title: 'T', state: null, phase: null, start: null, due: null, fields: {}, extra: 1 }] } },
      { ...base, snapshot: { ...validSnapshot(), milestones: [{ phaseKey: 'cadrage', label: 'Cadrage', plannedEnd: 12 }] } },
      { ...base, snapshot: { ...validSnapshot(), budget: { currency: 'EUR', planned: 'beaucoup', committed: null, actual: null, envelope: null } } },
      { ...base, snapshot: { items: [], milestones: [], budget: null } },
    ];
    let n = 1;
    for (const params of cases) {
      const [r] = await envoyer(s, lou, s.lou.id, 'Lou', n++, params);
      expect(r).toMatchObject({ status: 'refused', code: 'VALIDATION' });
    }
    expect(rows(s.p, s.gamma)).toEqual([]);
  });

  it('instantané trop gros : refus clair en français avant toute écriture (poste), rien journalisé ni écrit', async () => {
    const s = await chain({ bulk: 0 });
    const big = 'x'.repeat(90_000);
    const db = s.a.requireSession().db;
    const at = new Date(clock.at).toISOString();
    for (let i = 0; i < 50; i++) {
      db.run(
        `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'livrable', ?, ?, ?, NULL, ?, ?, 'Camille', ?, 'Camille')`,
        `01900000-0000-7000-8000-9${String(i).padStart(11, '0')}`,
        s.gamma,
        `GROS-${i}`,
        2000 + i,
        `Gros ${i}`,
        JSON.stringify({ description: big }),
        at,
        at,
      );
    }
    const error = await s.a.call('baselines.capture', { projectId: s.gamma, label: 'Énorme' }).then(
      () => null,
      (e: { code: string; message: string }) => e,
    );
    expect(error).toMatchObject({ code: 'VALIDATION' });
    expect(error!.message).toMatch(/trop volumineuse pour être partagée avec l’équipe/);
    expect(error!.message).toMatch(/Rien n’a été enregistré/);
    expect(error!.message).not.toMatch(/baselines|snapshot|journal/i);
    expect(rows(s.a, s.gamma)).toEqual([]);
    expect(journal(s.a)).toEqual([]);
    expect(s.a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'baseline_captured'")!.n).toBe(0);
  });

  it('projet de 5 000 objets : la référence tient dans la borne, voyage et reste identique partout', async () => {
    const s = await chain({ bulk: 5000 });
    const t0 = Date.now();
    const b = await s.a.call('baselines.capture', { projectId: s.gamma, label: 'Grande' });
    expect(b.itemCount).toBe(5001);
    const bytes = s.a.requireSession().db.get<{ n: number }>("SELECT LENGTH(params) AS n FROM sync_ops WHERE method = 'baselines.apply'")!.n;
    expect(bytes).toBeLessThan(4 * 1024 * 1024);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(snapshotOf(s.b, s.gamma).items).toHaveLength(5001);
    expect(Date.now() - t0).toBeLessThan(120_000);
  }, 300_000);

  it('rejeu : la même opération reçue deux fois n’écrit qu’une ligne ; une opération déjà vue du point est « duplicate »', async () => {
    const s = await chain();
    const lou = await s.joinAs('L', s.lou.id);
    const params = { projectId: s.gamma, label: 'Rejouée', snapshot: validSnapshot() };
    const [first] = await envoyer(s, lou, s.lou.id, 'Lou', 1, params, '01990000-0000-7000-8000-0000000b0aa0');
    expect(first!.status).toBe('applied');
    const [second] = await envoyer(s, lou, s.lou.id, 'Lou', 2, params, '01990000-0000-7000-8000-0000000b0aa0');
    expect(second!.status).toBe('duplicate');
    expect(rows(s.p, s.gamma)).toHaveLength(1);

    // Rejeu local direct deux fois (livraison répétée après une coupure) : une seule ligne, aucune erreur.
    const dispatcher = dispatcherOf(s.a);
    const replay = () =>
      dispatcher.replay({ id: '01990000-0000-7000-8000-0000000b0bb0', method: 'baselines.apply', params, createdIds: ['01990000-0000-7000-8000-0000000b1b00'], accountId: s.camille.id, accountName: 'Camille' } as never);
    expect((await replay()).ok).toBe(true);
    expect((await replay()).ok).toBe(true);
    expect(rows(s.a, s.gamma)).toHaveLength(1);
  });

  it('compte sans le droit de capture : refusé à l’appel comme avant, et au point pour une opération forgée', async () => {
    const s = await chain();
    const bob = await s.joinAs('C', s.bob.id);
    await expect(bob.x.call('baselines.capture', { projectId: s.gamma, label: 'Interdite' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(journal(bob.x)).toEqual([]);
    const [r] = await envoyer(s, bob, s.bob.id, 'Bob', 1, { projectId: s.gamma, label: 'Forgée', snapshot: validSnapshot() });
    expect(r).toMatchObject({ status: 'refused', code: 'FORBIDDEN' });
    expect(rows(s.p, s.gamma)).toEqual([]);
  });

  it('droit de capture accordé par capacité : « Prendre une référence » suffit à rejouer baselines.apply', async () => {
    const s = await chain();
    const role = await s.a.call('access.createRole', { name: 'Référencier', permissions: [{ grant: { kind: 'capability', method: 'baselines.capture' }, scope: { kind: 'workspace' } }, ...RO] });
    const eve = await s.a.call('access.createAccount', { name: 'Eve' });
    await s.a.call('access.assign', { accountId: eve.id, roleId: role.id, scope: { kind: 'workspace' } });
    await s.a.call('sync.syncNow');
    const e = await s.joinAs('E', eve.id);
    await e.x.call('baselines.capture', { projectId: s.gamma, label: 'Par capacité' });
    expect(await e.x.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(rows(s.p, s.gamma).map((r) => [r.label, r.captured_by])).toEqual([['Par capacité', 'Eve']]);
  });
});

describe('S3 — copie réduite (F5)', () => {
  it('un poste qui ne détient pas tout le projet ne peut pas enregistrer une référence : refus clair, rien journalisé', async () => {
    const s = await chain();
    const t = await s.joinAs('T', s.tia.id);
    await t.x.call('sync.syncNow');
    const error = await t.x.call('baselines.capture', { projectId: s.alpha, label: 'Partielle' }).then(
      () => null,
      (e: { code: string; message: string }) => e,
    );
    expect(error).toMatchObject({ code: "FORBIDDEN", message: "Ce poste ne détient pas tout le projet : la référence de base doit être enregistrée depuis un poste qui l'a en entier." });
    expect(journal(t.x)).toEqual([]);
    expect(t.x.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM project_baselines')!.n).toBe(0);
    // Un poste qui détient le projet en entier l'enregistre toujours.
    await s.b.call('baselines.capture', { projectId: s.alpha, label: 'Entière' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
  });
});
