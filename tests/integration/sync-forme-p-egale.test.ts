/**
 * Tranche T6b de la fiche `sync-documents` (§2.2 « `supersededEqualWrite` et la forme P », §2.17 CA-14, §3.1 T6b) :
 * forme d'écriture déclarée par genre d'entité (`ReplicationDeclaration.writeForms`) et refus d'une écriture égale au
 * point (`supersededEqualWrite`).
 *
 * Règle intégrée par T6 (quatrième tour) : la **règle d'entité** — une écriture égale à la valeur du point (sans
 * événement, déclarée par `noteUnrecordedWrite`) est refusée sans conflit dès qu'un autre nœud a écrit quoi que ce soit
 * sur la même entité depuis la base causale de l'auteur. Elle est gardée pour la forme L (capacités, décision I-5 A du
 * 18 octobre 2026) et pour toute entité sans déclaration ; elle est **ignorée** pour une entité dont le genre est
 * déclaré en forme P (CA-14) : en forme P, la convergence de la métadonnée commune ne dépend pas de ce refus (port au
 * retour, tranche T0p).
 *
 * Module témoin : le module `finance` re-déclaré **dans cet essai seulement** (aucune table réelle n'est déclarée en
 * forme P par cette tranche) : même identifiant, mêmes migrations et gestionnaires, sauf `finance.setCapacity`, remplacé
 * par une écriture « par clé » — seules les clés passées sont écrites (capacité ; unité si elle est passée), heure et
 * auteur de la ligne à chaque écriture ; aucune clé changée : écriture égale déclarée par `noteUnrecordedWrite` (clés
 * écrites, valeurs inchangées). Deux opérations séparées écrivent donc deux clés différentes de la même ligne, qui
 * partagent `updated_at` et `updated_by` : la situation de la forme P (§2.2, R-ECR-3).
 *
 * Limite écrite (fiche, §3.1 T6b) : sans port au retour (T0p), `updated_at` et `updated_by` de la ligne témoin diffèrent
 * d'un poste à l'autre après une écriture égale acceptée (ordre du poste d'origine et ordre du point) ; seules les
 * colonnes de valeur sont comparées ici. (h1) et (assoc-2) complets, trois espaces identiques, restent des essais de T4.
 *
 * Essais (fiche, §3.1 T6b) :
 * - (1) genre déclaré `'P'` : écriture égale de A pendant que B écrit une autre clé de la ligne — **acceptée** au point,
 *   aucun refus `supersededEqualWrite`, aucun conflit ; mêmes valeurs partout. Rouge sous la règle d'entité de la tête ;
 * - (2) même scénario, sans déclaration, avec une déclaration `'L'` ou `'A'`, ou avec une déclaration `'P'` d'un autre
 *   genre : refus actuel, sans conflit (rouge si la règle change pour toutes les tables) ;
 * - (2b) deux déclarations contradictoires du même genre (deux modules) : jamais deux formes pour une même table
 *   (§2.2) ; aucune n'est retenue, la règle d'entité s'applique ;
 * - (3) capacités réelles (forme L, I-5 A) : C10 ×2, C17, C20 et C21 restent ceux de `sync-capacites-equipe.test.ts`,
 *   rejoués avec cette tranche.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { noteUnrecordedWrite } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;
const KIND = 'finance_capacity';
const REFUSAL = 'Même valeur déjà au point';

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

/** Horloge des espaces, avancée d'une seconde entre deux étapes (même raison que dans `sync-capacites-equipe`). */
const clock = { at: Date.now() };

type WriteForms = Readonly<Record<string, 'A' | 'P' | 'L'>>;

/**
 * `finance.setCapacity` du module témoin : écriture par clé. Capacité toujours écrite ; unité écrite si elle est passée.
 * Clés changées : affectation, heure et auteur de la ligne, événement avec les seules clés changées. Aucune clé changée :
 * heure et auteur réécrits (ligne captée), écriture égale déclarée (`noteUnrecordedWrite`, clés écrites).
 */
function witnessSetCapacity(ctx: ModuleContext) {
  return (p: { projectId: string; resource: string; capacity: number | null; unit?: string | null }) => {
    const s = ctx.requireSession();
    s.tx(() => {
      const id = `${p.projectId}:${p.resource}`;
      const before = s.db.get<{ capacity: number; unit: string | null }>('SELECT capacity, unit FROM finance_capacities WHERE project_id = ? AND resource = ?', p.projectId, p.resource);
      if (!before || p.capacity === null) throw new Error('Module témoin : ligne existante et capacité attendues.');
      const written: { key: 'capacity' | 'unit'; before: unknown; after: unknown }[] = [{ key: 'capacity', before: before.capacity, after: p.capacity }];
      if (p.unit !== undefined) written.push({ key: 'unit', before: before.unit, after: p.unit });
      const changed = written.filter((w) => w.before !== w.after);
      const unit = p.unit === undefined ? before.unit : p.unit;
      s.db.run('UPDATE finance_capacities SET capacity = ?, unit = ?, updated_at = ?, updated_by = ? WHERE project_id = ? AND resource = ?', p.capacity, unit, s.now(), s.actor.name, p.projectId, p.resource);
      if (!changed.length) {
        noteUnrecordedWrite(s, {
          entityKind: KIND,
          entityId: id,
          projectId: p.projectId,
          changes: written.map((w) => ({ key: w.key, before: w.after, after: w.after })),
          summary: `Ligne témoin ${p.resource}`,
          operationId: s.callInfo().operationId,
        });
        return;
      }
      s.record({
        projectId: p.projectId,
        entityKind: KIND,
        entityId: id,
        action: 'finance.capacity_set',
        changes: changed.map((c) => ({ field: c.key, before: c.before, after: c.after })),
        data: { ref: 'Ligne témoin', title: p.resource, summary: `Ligne témoin ${p.resource}` },
      });
    });
    return [];
  };
}

/** Modules de l'essai : `finance` remplacé par le module témoin, déclaré avec `forms` ; modules en plus (`extra`). */
function modulesWith(forms: WriteForms | undefined, extra: BackendModule[] = []): BackendModule[] {
  return [
    ...BACKEND_MODULES.map((m) =>
      m.id !== 'finance'
        ? m
        : {
            ...m,
            replication: { ...m.replication, ...(forms ? { writeForms: forms } : {}) },
            createHandlers: (ctx: ModuleContext) => ({ ...m.createHandlers!(ctx), 'finance.setCapacity': witnessSetCapacity(ctx) }) as never,
          },
    ),
    ...extra,
  ] as BackendModule[];
}

/**
 * Chaîne réelle « poste → point → poste » : A (Camille), projet Alpha, ligne témoin (Claire : capacité 2, unité « j »)
 * posée avant le passage en équipe ; B (Lou, lecture et écriture sur l'espace) joint. Tous les espaces, point compris,
 * avec les mêmes modules.
 */
async function chain(forms: WriteForms | undefined, extra: BackendModule[] = []) {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  const root = env.root;
  const modules = modulesWith(forms, extra);
  const app = (name: string): BackendApp =>
    env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at), modules });
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  a.requireSession().db.run(`INSERT INTO finance_capacities (project_id, resource, capacity, unit, period, updated_at, updated_by) VALUES (?, 'Claire', 2, 'j', 'week', ?, 'Camille')`, alpha, new Date(clock.at).toISOString());
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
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
  const token = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  const b = app('Lou');
  await b.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  return { a, b, p, alpha };
}

const valuesOf = (x: BackendApp, projectId: string) => x.requireSession().db.get<{ capacity: number; unit: string | null }>(`SELECT capacity, unit FROM finance_capacities WHERE project_id = ? AND resource = 'Claire'`, projectId);
const refusedOf = async (x: BackendApp) => (await x.call('sync.journal')).entries.filter((e) => e.state === 'refused');

/**
 * Scénario commun : B écrit l'unité de la ligne (« h ») et synchronise ; A, sans tirer, ressaisit la capacité à sa
 * valeur (2, égale partout) puis synchronise ; B tire.
 */
async function equalWriteDuringOtherKey(s: Awaited<ReturnType<typeof chain>>) {
  await s.b.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 2, unit: 'h' });
  clock.at += 1000;
  expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
  await s.a.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 2 });
  clock.at += 1000;
  // Écriture égale captée sur A, sans événement, avec ses clés.
  expect(s.a.requireSession().db.all<{ state: string }>(`SELECT state FROM sync_ops WHERE method = 'finance.setCapacity'`)).toEqual([{ state: 'pending' }]);
  const sent = await s.a.call('sync.syncNow');
  clock.at += 1000;
  return sent;
}

describe('T6b — `supersededEqualWrite` et la forme P (CA-14)', () => {
  it('(1) genre déclaré en forme P : écriture égale de A pendant que B écrit une autre clé de la ligne — acceptée au point, aucun refus ni conflit, mêmes valeurs partout', async () => {
    const s = await chain({ [KIND]: 'P' });
    expect(await equalWriteDuringOtherKey(s)).toMatchObject({ ok: true, sent: 1, refused: 0, received: 1, receivedFailed: 0 });
    expect(await refusedOf(s.a)).toEqual([]);
    expect(await s.a.call('sync.conflicts')).toEqual([]);
    // Appliquée et gardée au journal du point, avec ses clés (base de la concurrence des écritures suivantes).
    const log = s.p.requireSession().db.get<{ status: string; message: string | null }>(`SELECT status, message FROM sync_authority_log WHERE json_extract(op, '$.method') = 'finance.setCapacity' AND json_extract(op, '$.accountName') = 'Camille'`);
    expect(log).toMatchObject({ status: 'applied' });
    expect(log?.message ?? '').not.toContain(REFUSAL);
    const keys = s.p.requireSession().db.all<{ value: string }>(`SELECT value FROM sync_state WHERE key LIKE 'op-keys:%'`).map((r) => JSON.parse(r.value) as Record<string, string[]>);
    expect(keys).toContainEqual({ [`${s.alpha}:Claire`]: ['capacity'] });
    // Distribuée : B la reçoit et la rejoue sans échec.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 0, received: 1, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 0 });
    for (const x of [s.p, s.a, s.b]) expect(valuesOf(x, s.alpha)).toEqual({ capacity: 2, unit: 'h' });
  });

  const keptCases: [string, WriteForms | undefined][] = [
    ['sans déclaration', undefined],
    ['genre déclaré en forme L (I-5 A)', { [KIND]: 'L' }],
    ['genre déclaré en forme A', { [KIND]: 'A' }],
    ['forme P déclarée pour un autre genre seulement', { autre_genre: 'P' }],
  ];
  for (const [label, forms] of keptCases) {
    it(`(2) ${label} : même scénario — refus actuel sans conflit (règle d’entité), mêmes valeurs partout`, async () => {
      const s = await chain(forms);
      expect(await equalWriteDuringOtherKey(s)).toMatchObject({ ok: true, sent: 0, refused: 1, received: 1, receivedFailed: 0 });
      expect(await s.a.call('sync.conflicts')).toEqual([]);
      const refused = await refusedOf(s.a);
      expect(refused.map((e) => [e.method, e.error?.code])).toEqual([['finance.setCapacity', 'CONFLICT']]);
      expect(refused[0]!.error?.message).toContain(REFUSAL);
      expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 0, receivedFailed: 0 });
      for (const x of [s.p, s.a, s.b]) expect(valuesOf(x, s.alpha)).toEqual({ capacity: 2, unit: 'h' });
    });
  }

  it('(2b) deux déclarations contradictoires du même genre (P et L, deux modules) : aucune forme retenue, refus actuel sans conflit', async () => {
    const other: BackendModule = { id: 'essai_formes', migrations: [], replication: { writeForms: { [KIND]: 'L' } } };
    const s = await chain({ [KIND]: 'P' }, [other]);
    expect(await equalWriteDuringOtherKey(s)).toMatchObject({ ok: true, sent: 0, refused: 1, received: 1, receivedFailed: 0 });
    expect(await s.a.call('sync.conflicts')).toEqual([]);
    expect((await refusedOf(s.a))[0]?.error?.message).toContain(REFUSAL);
  });
});
