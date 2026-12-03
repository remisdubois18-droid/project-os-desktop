/**
 * D2a, étape 3 — étiquettes sur deux postes et un point réels, en processus (UC-42 ; harnais de `d1b-colonnes-deux-postes`,
 * `checklists-deux-postes` et `d1a-ordre-deux-postes`). Postes simulés dans un seul processus : jamais deux PC.
 *
 * Les lignes sont comparées **sans leurs colonnes d'heure** (`created_at`, `updated_at`) ; l'ordre se compare par le nom plié
 * puis l'identifiant (`label.get`). Preuves : étiquette créée sur A arrivée à l'identique sur N et au point ; deux étiquettes
 * de même nom créées en même temps (deux lignes, aucun échec, aucun conflit) ; pose vue sur N ; cas croisés du retrait et de la
 * modification ; même pose écrite sur deux postes ; pose et enlèvement de la même pose (écart constaté, voir les limites de la
 * fiche) ; identifiant imposé forgé refusé sans arrêter la file ; poste ancien (R-ANCIEN) ; poste à lecture partielle (constat).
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
import { UUID_PATTERN } from '../../src/core/domain/ids';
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

function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
  const x = env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: wrapped,
  });
  return { x, contexts };
}

/** Lignes des deux tables, **sans heures** de ligne. */
const LABELS = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; project_id: string; name: string; color: string; created_by: string; updated_by: string }>(`SELECT id, project_id, name, color, created_by, updated_by FROM labels ORDER BY id`);
const POSES = (x: BackendApp) =>
  x.requireSession().db.all<{ item_id: string; label_id: string; project_id: string; created_by: string }>(`SELECT item_id, label_id, project_id, created_by FROM label_assignments ORDER BY item_id, label_id`);
const ITEMS = (x: BackendApp) => x.requireSession().db.all<{ id: string; rev: number; updated_at: string }>(`SELECT id, rev, updated_at FROM items ORDER BY id`);
const ALL = (x: BackendApp) => ({ labels: LABELS(x), poses: POSES(x) });
/** Opérations de ce poste refusées par le point au moment de l'envoi (tracées dans son journal de synchronisation). */
const refusedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string }>(`SELECT method FROM sync_ops WHERE state = 'refused'`);
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function world(modulesN: readonly BackendModule[] = BACKEND_MODULES) {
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
  const n = app('N', modulesN);
  await n.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n: n.x, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
  expect(run.realigned ?? false).toBe(false);
  return run;
};
/** Deux tours complets : tout ce qui a été écrit sur un poste est passé par le point et revenu sur l'autre. */
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};
const noConflict = async (w: { a: BackendApp; n: BackendApp }) => {
  for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
};
const same = (w: { a: BackendApp; n: BackendApp; p: BackendApp }) => {
  const point = ALL(w.p);
  expect(ALL(w.a)).toEqual(point);
  expect(ALL(w.n)).toEqual(point);
  return point;
};
const noFailure = (w: { a: BackendApp; n: BackendApp; p: BackendApp }) => {
  for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
};
const orphans = (x: BackendApp) => {
  const s = ALL(x);
  return s.poses.filter((pose) => !s.labels.some((l) => l.id === pose.label_id));
};

/** Un projet partagé avec Nina et trois cartes, synchronisés. */
async function project(w: Awaited<ReturnType<typeof world>>, options: { suppression?: boolean } = {}) {
  const p = await w.a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
  if (options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: p.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
  const cards = [];
  for (const t of ['un', 'deux', 'trois']) cards.push(await w.a.call('items.create', { projectId: p.id, typeKey: 'action', title: t }));
  await settle(w);
  return { project: p, cards };
}
const labelId = (s: { labels: { id: string; name: string }[] }, name: string) => s.labels.find((l) => l.name === name)!.id;

describe('D2a : étiquettes sur deux postes et un point (UC-42)', () => {
  it('une étiquette créée sur A arrive sur N et au point à l’identique ; deux étiquettes créées en même temps, même nom compris, sont partout : deux lignes, aucun échec, aucun conflit', async () => {
    const w = await world();
    const { project: pr } = await project(w);
    await w.a.call('label.create', { projectId: pr.id, name: 'Urgent', color: 'rouge' });
    await settle(w);
    const point = same(w);
    expect(point.labels).toHaveLength(1);
    expect(point.labels[0]!.id).toMatch(UUID_PATTERN);
    expect(point.labels[0]).toMatchObject({ name: 'Urgent', color: 'rouge', created_by: 'Camille', updated_by: 'Camille', project_id: pr.id });

    await w.a.call('label.create', { projectId: pr.id, name: 'Client', color: 'bleu' });
    await w.n.call('label.create', { projectId: pr.id, name: 'Client', color: 'vert' });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    const after = same(w);
    expect(after.labels.filter((l) => l.name === 'Client')).toHaveLength(2);
    const read = async (x: BackendApp) => (await x.call('label.get', { projectId: pr.id })).labels.map((l) => l.id);
    const order = await read(w.p);
    expect(order).toHaveLength(3);
    expect(await read(w.a)).toEqual(order);
    expect(await read(w.n)).toEqual(order);
  }, 300_000);

  it('une pose faite sur A est vue sur N et au point ; l’enlèvement fait sur N est vu sur A ; la carte n’est pas modifiée', async () => {
    const w = await world();
    const { project: pr, cards } = await project(w);
    const id = labelId(await w.a.call('label.create', { projectId: pr.id, name: 'Urgent', color: 'rouge' }), 'Urgent');
    await settle(w);
    const itemsBefore = ITEMS(w.p);
    await w.a.call('label.attach', { itemId: cards[0]!.id, labelId: id });
    await w.a.call('label.attach', { itemId: cards[1]!.id, labelId: id });
    await settle(w);
    noFailure(w);
    const point = same(w);
    expect(point.poses.map((x) => x.item_id).sort()).toEqual([cards[0]!.id, cards[1]!.id].sort());
    expect(ITEMS(w.p)).toEqual(itemsBefore);
    expect(ITEMS(w.n)).toEqual(itemsBefore);
    await w.n.call('label.detach', { itemId: cards[0]!.id, labelId: id });
    await settle(w);
    noFailure(w);
    expect(same(w).poses.map((x) => x.item_id)).toEqual([cards[1]!.id]);
  }, 300_000);

  describe('cas croisés', () => {
    it('(i) A retire X pendant que N la pose sur une carte : trois postes identiques, aucune pose orpheline, la pose de N refusée là où X n’existe plus (tracée)', async () => {
      const w = await world();
      const { project: pr, cards } = await project(w);
      const id = labelId(await w.a.call('label.create', { projectId: pr.id, name: 'Urgent', color: 'rouge' }), 'Urgent');
      await settle(w);
      await w.a.call('label.remove', { projectId: pr.id, id });
      await w.n.call('label.attach', { itemId: cards[0]!.id, labelId: id });
      await settle(w);
      await noConflict(w);
      const point = same(w);
      expect(point.labels).toEqual([]);
      expect(point.poses).toEqual([]);
      for (const x of [w.a, w.n, w.p]) expect(orphans(x)).toEqual([]);
      const failed = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p)];
      expect(failed.length).toBeGreaterThan(0);
      for (const f of failed) expect(f.method).toBe('label.attach');
    }, 300_000);

    it('(ii) A pose X sur une carte pendant que N retire X : mêmes constats', async () => {
      const w = await world();
      const { project: pr, cards } = await project(w);
      const id = labelId(await w.a.call('label.create', { projectId: pr.id, name: 'Urgent', color: 'rouge' }), 'Urgent');
      await settle(w);
      await w.a.call('label.attach', { itemId: cards[0]!.id, labelId: id });
      await w.n.call('label.remove', { projectId: pr.id, id });
      await settle(w);
      await noConflict(w);
      const point = same(w);
      expect(point.labels).toEqual([]);
      expect(point.poses).toEqual([]);
      for (const x of [w.a, w.n, w.p]) expect(orphans(x)).toEqual([]);
      for (const f of [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p)]) expect(f.method).toBe('label.attach');
    }, 300_000);

    it('(iii) A modifie X pendant que N la retire : le retrait s’applique partout, la modification est refusée en réception sans arrêter la file', async () => {
      const w = await world();
      const { project: pr } = await project(w);
      const id = labelId(await w.a.call('label.create', { projectId: pr.id, name: 'Urgent', color: 'rouge' }), 'Urgent');
      await settle(w);
      await w.a.call('label.update', { projectId: pr.id, id, name: 'À traiter' });
      await w.n.call('label.remove', { projectId: pr.id, id });
      await settle(w);
      await noConflict(w);
      expect(same(w).labels).toEqual([]);
      // refusée en réception (« reçue non appliquée ici ») ou par le point à l'envoi : tracée dans les deux cas, jamais silencieuse
      const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
      expect(traced.length).toBeGreaterThan(0);
      for (const f of traced) expect(f.method).toBe('label.update');
      // la file continue : une étiquette créée ensuite voyage
      await w.a.call('label.create', { projectId: pr.id, name: 'Après', color: 'gris' });
      await settle(w);
      expect(LABELS(w.n).map((l) => l.name)).toEqual(['Après']);
    }, 300_000);

    it('(iv) la même pose écrite sur A et sur N avant synchronisation : idempotente, aucun échec, aucun conflit', async () => {
      const w = await world();
      const { project: pr, cards } = await project(w);
      const id = labelId(await w.a.call('label.create', { projectId: pr.id, name: 'Urgent', color: 'rouge' }), 'Urgent');
      await settle(w);
      await w.a.call('label.attach', { itemId: cards[2]!.id, labelId: id });
      await w.n.call('label.attach', { itemId: cards[2]!.id, labelId: id });
      await settle(w);
      await noConflict(w);
      noFailure(w);
      // Constat : la pose est la même partout (une ligne), mais son auteur peut différer d'un poste à l'autre : chaque poste garde
      // l'auteur de sa propre écriture, le point celui de la première arrivée. Aucune règle ne se fonde sur cet auteur.
      const keys = (x: BackendApp) => POSES(x).map((p) => `${p.item_id}/${p.label_id}`);
      expect(keys(w.p)).toHaveLength(1);
      expect(keys(w.a)).toEqual(keys(w.p));
      expect(keys(w.n)).toEqual(keys(w.p));
      expect(LABELS(w.a)).toEqual(LABELS(w.p));
      expect(LABELS(w.n)).toEqual(LABELS(w.p));
    }, 300_000);

    it('(v) pose sur A et enlèvement de la même pose sur N avant synchronisation : écart constaté tel quel, puis une écriture suivante de cette pose ramène les trois postes ensemble', async () => {
      const w = await world();
      const { project: pr, cards } = await project(w);
      const id = labelId(await w.a.call('label.create', { projectId: pr.id, name: 'Urgent', color: 'rouge' }), 'Urgent');
      await w.a.call('label.attach', { itemId: cards[0]!.id, labelId: id });
      await settle(w);
      same(w);
      // A enlève puis repose la pose ; N l'enlève : deux écritures de la même ligne en sens contraires.
      await w.a.call('label.detach', { itemId: cards[0]!.id, labelId: id });
      await w.a.call('label.attach', { itemId: cards[0]!.id, labelId: id });
      await w.n.call('label.detach', { itemId: cards[0]!.id, labelId: id });
      await settle(w);
      await noConflict(w);
      noFailure(w);
      const has = (x: BackendApp) => POSES(x).length;
      const seen = { a: has(w.a), n: has(w.n), p: has(w.p) };
      // Constat (même famille que D1A, « Demandes » 9) : le point garde le dernier écrit ; aucun échec, aucun conflit présenté.
      // Les trois postes ne se rejoignent pas forcément : on fixe ici ce que l'essai a observé, sans le promettre.
      expect(seen).toEqual(OBSERVED_V);
      // Une écriture suivante de la même pose ramène les trois postes ensemble.
      await w.a.call('label.detach', { itemId: cards[0]!.id, labelId: id });
      await w.a.call('label.attach', { itemId: cards[0]!.id, labelId: id });
      await settle(w);
      noFailure(w);
      expect(POSES(w.a).map((p) => p.item_id)).toEqual([cards[0]!.id]);
      expect(POSES(w.n).map((p) => p.item_id)).toEqual([cards[0]!.id]);
      expect(POSES(w.p).map((p) => p.item_id)).toEqual([cards[0]!.id]);
    }, 300_000);
  });

  describe('identifiant imposé forgé', () => {
    interface OpRow {
      id: string;
      method: string;
      params: string | null;
      created_ids: string;
    }
    const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);
    const forge = (a: BackendApp, from: OpRow, id: string, params: unknown, createdIds: string[]): void => {
      a.requireSession().db.run(
        `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
         SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
        id,
        JSON.stringify(params),
        JSON.stringify(createdIds),
        from.id,
      );
    };
    const stateOf = (a: BackendApp, id: string) => {
      const r = a.requireSession().db.get<{ state: string; error: string | null }>('SELECT state, error FROM sync_ops WHERE id = ?', id);
      return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string }) : undefined } : undefined;
    };

    it.each(['../x', 'x'.repeat(64), '..\\x'])('identifiant %j pour label.create : refusé, aucune étiquette à ce nom, la file continue', async (hostile) => {
      const w = await world();
      const { project: pr } = await project(w);
      await w.a.call('label.create', { projectId: pr.id, name: 'Réelle', color: 'bleu' });
      await settle(w);
      const original = opsOf(w.a, 'label.create').at(-1)!;
      forge(w.a, original, 'op-forgee-etiquette', { ...JSON.parse(original.params!), name: 'Forgée' }, [hostile]);
      await w.a.call('sync.syncNow');
      await settle(w);
      expect(stateOf(w.a, 'op-forgee-etiquette')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
      for (const x of [w.a, w.n, w.p]) expect(LABELS(x).filter((l) => l.name === 'Forgée' || l.id === hostile)).toEqual([]);
      await w.a.call('label.create', { projectId: pr.id, name: 'Après', color: 'gris' });
      await settle(w);
      expect(LABELS(w.n).map((l) => l.name)).toContain('Après');
    }, 300_000);

    it('identifiant vide : le point refuse la requête entière (« Requête invalide. »), aucune étiquette nulle part ; retirée de la file de son auteur, les opérations suivantes passent', async () => {
      const w = await world();
      const { project: pr } = await project(w);
      await w.a.call('label.create', { projectId: pr.id, name: 'Réelle', color: 'bleu' });
      await settle(w);
      const original = opsOf(w.a, 'label.create').at(-1)!;
      forge(w.a, original, 'op-forgee-vide', { ...JSON.parse(original.params!), name: 'Forgée' }, ['']);
      const run = await w.a.call('sync.syncNow');
      expect(run).toMatchObject({ ok: false, message: 'Requête invalide.', sent: 0 });
      for (const x of [w.a, w.n, w.p]) expect(LABELS(x).filter((l) => l.name === 'Forgée')).toEqual([]);
      w.a.requireSession().db.run(`DELETE FROM sync_ops WHERE id = 'op-forgee-vide'`);
      await w.a.call('label.create', { projectId: pr.id, name: 'Après', color: 'gris' });
      await settle(w);
      expect(LABELS(w.n).map((l) => l.name)).toContain('Après');
    }, 300_000);
  });

  it('poste ancien (R-ANCIEN) : il saute l’opération « 1 reçue non appliquée ici », sans arrêt ni divergence signalée', async () => {
    const older = BACKEND_MODULES.map((m) =>
      m.id === 'labels'
        ? {
            ...m,
            createHandlers: (ctx: ModuleContext) => {
              const handlers = { ...m.createHandlers!(ctx) };
              delete handlers['label.create'];
              return handlers;
            },
          }
        : m,
    );
    const w = await world(older);
    const { project: pr } = await project(w);
    await w.a.call('label.create', { projectId: pr.id, name: 'Reçue par un poste ancien', color: 'bleu' });
    const later = await w.a.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'Après l’étiquette' });
    const out: unknown[] = [];
    for (let i = 0; i < 3; i++) out.push(await w.a.call('sync.syncNow'), await w.n.call('sync.syncNow'));
    const journalN = await w.n.call('sync.journal');
    expect(out[1]).toMatchObject({ ok: true, receivedFailed: 1, message: expect.stringContaining('1 reçue non appliquée ici') });
    expect(LABELS(w.a)).toHaveLength(1);
    expect(LABELS(w.n)).toHaveLength(0);
    expect(w.n.requireSession().db.all(`SELECT id FROM items WHERE id = ?`, later.id)).toHaveLength(1);
    expect(journalN.divergences).toEqual([]);
  }, 300_000);

  it('poste à lecture partielle : constat de ce qu’il reçoit des étiquettes et des poses (portée projet), écrit sans être promis', async () => {
    const w = await world();
    const pr = await w.a.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });
    const own = await w.a.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'Carte lue' });
    const other = await w.a.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'Carte non lue' });
    const role = await w.a.call('access.createRole', { name: 'Lecture d’une carte', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: own.id } }] });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: role.id, scope: { kind: 'project', projectId: pr.id } });
    const id = labelId(await w.a.call('label.create', { projectId: pr.id, name: 'Secrète', color: 'rouge' }), 'Secrète');
    await w.a.call('label.attach', { itemId: own.id, labelId: id });
    await w.a.call('label.attach', { itemId: other.id, labelId: id });
    await settle(w);
    noFailure(w);
    const received = { labels: LABELS(w.n).map((l) => l.name), poses: POSES(w.n).map((x) => x.item_id === own.id ? 'carte lue' : x.item_id === other.id ? 'carte non lue' : 'autre'), items: w.n.requireSession().db.all<{ id: string }>('SELECT id FROM items WHERE project_id = ?', pr.id).length, projects: w.n.requireSession().db.all<{ id: string }>('SELECT id FROM projects WHERE id = ?', pr.id).length };
    // Constat à écrire dans les limites de la fiche : les tables sont de portée projet ; l'essai ne promet rien d'autre.
    expect(received).toEqual(OBSERVED_PARTIAL);
    // L'API de lecture, elle, refuse toujours ce compte (lecture limitée).
    await expect(w.n.call('label.get', { projectId: pr.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 300_000);
});

// Valeurs observées à l'exécution (voir le Journal et les limites de la fiche) : constat, pas promesse.
const OBSERVED_V: { a: number; n: number; p: number } = { a: 0, n: 1, p: 1 };
const OBSERVED_PARTIAL: { labels: string[]; poses: string[]; items: number; projects: number } = { labels: [], poses: [], items: 0, projects: 0 };

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * ne retire plus une étiquette (`label.remove`). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : D2a, second compte en Modification seule', () => {
  it('retirer une étiquette (label.remove) : FORBIDDEN, rien d’écrit', async () => {
    const w = await world();
    const { project: pr } = await project(w, { suppression: false });
    const id = labelId(await w.a.call('label.create', { projectId: pr.id, name: 'Urgent', color: 'rouge' }), 'Urgent');
    await settle(w);
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    await expect(w.n.call('label.remove', { projectId: pr.id, id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    for (const x of [w.a, w.n]) expect((await x.call('label.get', { projectId: pr.id })).labels.map((l) => l.id)).toEqual([id]);
    expect(refusedHere(w.n)).toEqual([]);
  }, 300_000);
});
