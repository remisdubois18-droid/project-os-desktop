/**
 * Tranche T6 de la fiche `sync-documents` (§2.15 lignes « Finance » et « Portefeuille », §3) : capacités des ressources
 * en équipe (R-03/D-13 travail d'équipe, R-12/D-18 capacités par projet et capacité partagée ; UC-18, UC-21, UC-42).
 * `finance_capacities` (portée projet) et `portfolio_capacities` (portée espace) sont répliquées ; `finance.setCapacity`
 * et `portfolio.setCapacity` sont captées telles quelles. Chaîne réelle « poste → point → poste » (applications backend
 * réelles, `PointAuthority` + serveur HTTP en boucle locale), forme de `sync-fichiers-introuvables.test.ts`.
 * Garde-fou du propriétaire : une divergence entre sources est visible et arbitrable ; une synchronisation ne choisit
 * pas automatiquement quelle vérité métier écraser.
 * - C1 : capacité posée sur A (projet et partagée) vue sur B après synchronisation, charge recalculée sur B
 *   (`finance.workload`, `portfolio.workload`) ; modification et retrait suivent ; historique reproduit ;
 * - C2 : copie réduite (compte qui ne lit qu'Alpha) : capacité de Beta absente de l'état initial et du tirage ;
 *   compte à lecture partielle d'Alpha (type seulement) : aucune capacité d'Alpha ;
 * - C3 : compte en lecture seule : `setCapacity` refusé sur son poste (rien au journal) et au point (envoi direct) ;
 * - C4 : droit d'écriture retiré pendant un travail hors ligne : refus du point présenté (capacité visée identifiée),
 *   valeur du point inchangée ; une fois le droit rendu, « renvoyer ma saisie » la refait par une saisie ordinaire,
 *   captée bien que la valeur soit déjà celle de ce poste : trois espaces identiques (relecture du tour 2, défaut R6) ;
 * - C11 : renvoi refusé si la valeur de ce poste a changé depuis la saisie refusée ; « prendre acte », droit rendu, puis
 *   nouvelle saisie de la même valeur : captée, envoyée, trois espaces identiques (défaut R6 fermé : `setCapacity` capte
 *   une saisie de la valeur déjà présente) ;
 * - C12 : méthode du projet migrée sur un autre poste pendant la saisie (unité « j » → « h », défaut R7) : le rejeu au
 *   point écrirait « h » quand l'auteur a écrit « j » — conflit présenté (`context.unit`), jamais une capacité
 *   réinterprétée ; nouvelle saisie selon la méthode reçue, appliquée partout (tables répliquées identiques hors
 *   `project_migrations`, écart préexistant à T6) ; « prendre acte » garde la saisie sur ce poste seulement, ignorée dans
 *   la charge (EC-26), et une nouvelle saisie rejoint le point ; migration qui ne change pas l'unité : jamais un conflit ;
 * - C13 à C15 : « saisir » sur un conflit resté ouvert après une nouvelle saisie synchronisée (sonde R3), après un tirage
 *   en échec (refus des faits tant que la valeur du point n'est pas reçue, sonde R2), et deux saisies refusées fusionnées
 *   en un conflit dont « la vôtre » est la dernière (sonde R5) ;
 * - C5 à C9 : écritures concurrentes de la même capacité (hors ligne des deux côtés, en ligne sans tirage, retrait
 *   contre modification, retour à la valeur de base, poste d'une version antérieure, nom long) : conflit « même champ »
 *   présenté sur le poste de la seconde écriture, valeur du point gardée, et **trois espaces identiques** (empreintes
 *   des tables répliquées de A, B et du point comparées après chaque synchronisation) ; arbitrage par nouvelle saisie
 *   (opération ordinaire, envoyée) ou « prendre acte » — jamais un « garder la mienne » sans écriture ;
 * - C10 : même valeur posée sur deux postes, dans les deux ordres d'heure : jamais un conflit, trois espaces identiques,
 *   heure et auteur compris — depuis le quatrième tour, la seconde saisie, égale à la valeur du point et concurrente de
 *   la première, y est refusée sans conflit ; heure et auteur de la saisie appliquée par le point, partout ;
 * - A1 à A6 : audit des autres écritures captées d'une table répliquée hors objets. A1 (date d'un jalon, rôle de
 *   projet) : couvert par la détection générique, conflit présenté, clé différente appliquée. A2 et A3 (point d'ordre du
 *   jour, notes d'une réunion) : non couverts (événements sans changements par clé) — attentes cibles en `it.fails`,
 *   correctif du module des réunions décrit au rapport. A6 (compte associé à un rôle de projet, sonde R4) et RV1 (deux
 *   rôles différents du même projet écrits sur deux postes) : limite générale du mécanisme, figée en `it.fails` — une
 *   colonne écrite absente des changements de l'événement lui échappe (compte associé ; colonne JSON des rôles réécrite
 *   entière ; heure et auteur de la ligne) ; correctifs décrits au rapport.
 * - troisième tour (relecture du second, bloc « T6, troisième tour ») : R1 (sonde S4) et audit des valeurs rendues ou
 *   dérivées (la règle 2 ne compare plus que les valeurs relues dans le contexte, jamais un paramètre) ; C16 (saisie
 *   identique captée sans événement, puis écriture concurrente) ; C17 (sondes S3, S8 : saisie identique refusée sans
 *   conflit après une autre valeur écrite ailleurs) ; C18 (sonde S7 : clés concurrentes inconnues, appliquée comme
 *   avant) ; C19 (sonde S10 : refus d'une ressaisie identique, capacité nommée, renvoyable) ; C20 et C21 (mutations MX13
 *   et MX6). Écrits et exécutés d'abord sur le code du second tour : R1 ×2, C16 à C20 rouges ; C21 vert (garde de
 *   mutation).
 * - quatrième tour (relecture du troisième, bloc « T6, quatrième tour ») : C22 ×2 (sondes Z2, Z2b et Z2c : poste qui
 *   migre la méthode avant de recevoir une saisie — rejouée telle que le point l'a appliquée, contexte figé) ; C22c
 *   (contrat : unité et période d'une saisie directe celles de la méthode) ; C23 ×2 (sondes Z3, Z3b : saisie égale
 *   concurrente refusée sans conflit, heure et auteur identiques partout) ; C24 (sonde Z4 : message du refus juste pour
 *   l'auteur) ; C25 (mutation M13 : déclarations effacées) ; C26 (audit : seules les capacités d'un projet sont figées).
 *   Écrits et exécutés d'abord sur le code du troisième tour : C10 ×2, C22 ×2, C22c, C23 ×2, C24 et C26 rouges ; C25
 *   vert (garde de mutation, tuée par la mutation MP11).
 * Écrit et exécuté d'abord sur le code sans déclaration de réplication (C1 à C4 rouges), puis C4 à C9 et A1 sur le noyau
 * de synchronisation sans détection générique (rouges : aucun conflit, B divergent) ; C4, C10, C11 et C12 sur le code du
 * tour 2 (rouges : saisie de la même valeur jamais captée, heure et auteur divergents, capacité réinterprétée sans
 * conflit) ; C13 à C15 sur le code du tour 2 (rouges : « saisir » refusé à tort ou accepté avant réception, « la vôtre »
 * = première saisie).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { PortfolioService } from '../../src/backend/modules/portfolio/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { phasesMethod } from '../../src/core/methods/builtin';
import { unrecordedWritesOf } from '../../src/core/sync';
import { formatHlc } from '../../src/core/sync/hlc';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;
const RO = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] as const;
/** Semaine du lundi 5 octobre 2026 : charges des actions d'essai (échéances les 7 et 8 octobre). */
const WEEK = '2026-10-05';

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

/**
 * Horloge des espaces (`session.now()`), avancée d'une seconde après chaque comparaison des espaces (`identical`).
 * Limite préexistante, hors de cette tranche [V] : sur le poste d'origine, l'heure d'une écriture (`updated_at`, lue
 * par le service pendant l'appel) et l'heure de l'opération (`at`, lue par la session après lui, puis rejouée partout)
 * sont deux lectures de l'horloge, qui diffèrent parfois d'une milliseconde ; les empreintes du poste d'origine et du
 * point diffèrent alors sur cette seule colonne. Une horloge qui n'avance qu'entre deux étapes rend la comparaison
 * exacte et déterministe sans rien masquer d'autre : une heure prise ailleurs qu'à l'opération au rejeu (`new Date()`)
 * reste vue (mutation M4). Correctif proposé dans `session.ts` (rapport de la tranche).
 */
const clock = { at: Date.now() };

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
}

/**
 * Chaîne réelle : poste A (Camille, administratrice), deux projets de la méthode d'exemple de pilotage (charge en
 * « j » par semaine), une action de Claire dans chacun ; capacités posées **avant** le passage en équipe (Beta :
 * 2 j ; partagée : 6 j). Comptes : Lou (lecture et écriture sur l'espace, poste B), Bob (lecture d'Alpha seulement),
 * Tia (lecture des seules actions d'Alpha : copie partielle). Point ouvert sur l'archive de A ; B joint sous Lou.
 */
async function chain(opts: { audit?: boolean } = {}) {
  env = testEnv();
  // Une heure avant l'heure réelle : jamais une opération « en avance » sur le point (garde LK3-2).
  clock.at = Date.now() - 3_600_000;
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Claire', charge: 3, echeance: '2026-10-07' } });
  await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Bascule', fields: { responsable: 'Claire', charge: 4, echeance: '2026-10-08' } });
  await a.call('finance.setCapacity', { projectId: beta, resource: 'Claire', capacity: 2 });
  await a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 6 });
  // Audit (A1 à A3) : projet Gamma d'une méthode par phases à rôles de projet (jalons et rôles, ADR-R7) ; réunion
  // d'Alpha avec un point d'ordre du jour — écritures captées d'autres tables répliquées qui ne sont pas des objets.
  let gamma = '';
  let meeting = '';
  let agendaPoint = '';
  if (opts.audit) {
    await a.call('methods.importDefinition', { definition: { ...structuredClone(phasesMethod), key: 'exemple.phases_roles', version: '1.0.0', name: 'Méthode par phases à rôles (essai)', projectRoles: [{ key: 'chef', label: 'Chef de projet' }, { key: 'sponsor', label: 'Commanditaire' }] } });
    gamma = (await a.call('projects.create', { name: 'Gamma', methodKey: 'exemple.phases_roles', methodVersion: '1.0.0' })).id;
    meeting = (await a.call('meetings.schedule', { projectId: alpha, title: 'Comité', date: '2026-10-09' })).meeting.id;
    agendaPoint = (await a.call('meetings.addAgendaPoint', { meetingId: meeting, title: 'Charge de Claire' })).id;
  }

  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const tia = await a.call('access.createAccount', { name: 'Tia' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  const ro = await a.call('access.createRole', { name: 'Lecture', permissions: [...RO] });
  const actions = await a.call('access.createRole', { name: 'Actions d’Alpha', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha } }] });
  const louRw = await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: bob.id, roleId: ro.id, scope: { kind: 'project', projectId: alpha } });
  await a.call('access.assign', { accountId: tia.id, roleId: actions.id, scope: { kind: 'workspace' } });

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

  /** Poste joint sous le jeton du compte `accountId`, compte choisi. */
  const join_ = async (name: string, accountId: string) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const x = app(name);
    const joined = await x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return { x, token, node: joined.node };
  };
  const b = (await join_('B', lou.id)).x;
  return { root, url, a, b, p, alpha, beta, gamma, meeting, agendaPoint, camille, lou, bob, tia, ro, louRw, join: join_ };
}

const capacityOf = (x: BackendApp, projectId: string, resource: string) => x.requireSession().db.get<{ capacity: number; unit: string | null; period: string | null; updated_by: string }>('SELECT capacity, unit, period, updated_by FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, resource);
const sharedOf = (x: BackendApp, resource: string) => x.requireSession().db.get<{ capacity: number; updated_by: string }>(`SELECT capacity, updated_by FROM portfolio_capacities WHERE resource = ? AND unit = 'j' AND period = 'week'`, resource);
/**
 * R5-D1 (a), BAO-4 relance 6 : lecture de la charge au jour que l'essai suppose (lundi 5 octobre 2026, 10 h du poste). L'horloge
 * fixée est celle des postes (`clock`, ci-dessus), et seulement le temps de la lecture, qui n'écrit rien : les opérations et le
 * point gardent leur heure. Sans elle, les échéances d'octobre 2026, passées, rendent les éléments « non planifiés » (D-264, q. 4).
 */
const onTestDay = async <T,>(read: () => Promise<T>): Promise<T> => {
  const kept = clock.at;
  clock.at = new Date(2026, 9, 5, 10, 0, 0).getTime();
  try {
    return await read();
  } finally {
    clock.at = kept;
  }
};
/** Ligne de charge d'une ressource (capacité appliquée, capacités ignorées) et sa cellule de la semaine d'essai. */
const financeRow = async (x: BackendApp, projectId: string, resource: string) => {
  const w = await onTestDay(() => x.call('finance.workload', { projectId }));
  const row = w.resources.find((r) => r.resource === resource);
  return { capacity: row?.capacity ?? null, ignored: w.ignoredCapacities.length, cell: row?.cells.find((c) => c.period === WEEK) };
};
const sharedClaire = async (x: BackendApp) => (await onTestDay(() => x.call('portfolio.workload', { period: 'week' }))).groups.find((g) => g.unit === 'j')?.resources.find((r) => r.resource === 'Claire');
/** Opérations de capacité gardées « locales » (jamais envoyées) au journal du poste. */
const localCapacityOps = (x: BackendApp) => x.requireSession().db.all<{ method: string; reason: string }>(`SELECT method, reason FROM sync_ops WHERE state = 'local' AND method LIKE '%.setCapacity'`);
const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
/**
 * Espaces identiques (contenu répliqué, toutes tables déclarées) : empreintes de chaque poste à copie entière comparées
 * à celles du point — capacité, unité, période, heure et auteur de la dernière modification compris.
 */
function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
  clock.at += 1000;
}
/** Pair (projet Beta, capacité partagée) de Claire, sur un espace. */
const pair = (x: BackendApp, beta: string) => [capacityOf(x, beta, 'Claire')?.capacity ?? null, sharedOf(x, 'Claire')?.capacity ?? null];
const historyOf = (x: BackendApp, action: string, entityId: string) =>
  x.requireSession().db.all<{ changes: string; actor_name: string }>(`SELECT changes, actor_name FROM events WHERE action = ? AND entity_id = ? ORDER BY seq`, action, entityId).map((h) => [h.actor_name, JSON.parse(h.changes)[0]?.after ?? null]);

describe('T6 — capacités des ressources en équipe (R-03, R-12)', () => {
  it('C1 + C2 : capacité posée sur A vue sur B, charge recalculée ; copie réduite et copie partielle sans capacité d’un projet non lu', async () => {
    const s = await chain();
    identical(s.p, s.a, s.b);
    // État initial : capacités posées avant le passage en équipe, présentes chez Lou (lit tout).
    expect(capacityOf(s.b, s.beta, 'Claire')).toMatchObject({ capacity: 2 });
    expect(sharedOf(s.b, 'Claire')).toMatchObject({ capacity: 6 });

    // A : capacité d'Alpha posée (2 j, sous la charge de 3 j : surcharge), capacité partagée ramenée à 5 j.
    await s.a.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 2 });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
    expect(localCapacityOps(s.a)).toEqual([]);
    // Captées telles quelles : paramètres de l'appel seuls (aucun chemin, aucun identifiant créé), « à envoyer », avec
    // les changements de l'auteur (base de la détection des écritures concurrentes).
    expect(s.a.requireSession().db.all<{ method: string; params: string; created_ids: string; state: string; changes: string | null }>(`SELECT method, params, created_ids, state, changes FROM sync_ops WHERE method LIKE '%.setCapacity' ORDER BY local_seq`).map((r) => [r.method, JSON.parse(r.params), r.created_ids, r.state, JSON.parse(r.changes ?? 'null')])).toEqual([
      [
        'finance.setCapacity',
        { projectId: s.alpha, resource: 'Claire', capacity: 2 },
        '[]',
        'pending',
        [
          { key: 'capacity', before: null, after: 2 },
          { key: 'unit', before: null, after: 'j' },
          { key: 'period', before: null, after: 'week' },
        ],
      ],
      ['portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 }, '[]', 'pending', [{ key: 'capacity', before: 6, after: 5 }]],
    ]);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    expect(capacityOf(s.p, s.alpha, 'Claire')).toMatchObject({ capacity: 2, unit: 'j', period: 'week', updated_by: 'Camille' });
    expect(sharedOf(s.p, 'Claire')).toMatchObject({ capacity: 5, updated_by: 'Camille' });
    identical(s.p, s.a);

    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 2, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(await s.b.call('finance.capacities', { projectId: s.alpha })).toEqual([expect.objectContaining({ resource: 'Claire', capacity: 2, unit: 'j', period: 'week', updatedBy: 'Camille' })]);
    // Capacité appliquée à la charge (jamais ignorée : même unité et période que la méthode) et surcharge sur B.
    expect(await financeRow(s.b, s.alpha, 'Claire')).toMatchObject({ capacity: 2, ignored: 0, cell: { load: 3, overload: true } });
    // Charge partagée recalculée sur B : 3 j (Alpha) + 4 j (Beta) = 7 j pour 5 j de capacité partagée.
    expect(await sharedClaire(s.b)).toMatchObject({ capacity: 5 });
    expect((await sharedClaire(s.b))!.cells.find((c) => c.period === WEEK)).toMatchObject({ load: 7, overload: true });
    // Historique reproduit sur B, avec les valeurs avant et après (finance, unité et période comprises ; portefeuille).
    const ev = s.b.requireSession().db.get<{ changes: string; actor_name: string }>(`SELECT changes, actor_name FROM events WHERE action = 'finance.capacity_set' AND entity_id = ?`, `${s.alpha}:Claire`);
    expect(ev && JSON.parse(ev.changes)).toEqual([
      { field: 'capacity', before: null, after: 2 },
      { field: 'unit', before: null, after: 'j' },
      { field: 'period', before: null, after: 'week' },
    ]);
    const evShared = s.b.requireSession().db.get<{ changes: string }>(`SELECT changes FROM events WHERE action = 'portfolio.capacity_set' AND entity_id = 'Claire:j:week' ORDER BY seq DESC LIMIT 1`);
    expect(evShared && JSON.parse(evShared.changes)).toEqual([{ field: 'capacity', before: 6, after: 5 }]);

    // Modification puis retrait sur B (Lou) : retrouvés sur A.
    await s.b.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 4 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: null });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    identical(s.p, s.b);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 2, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(capacityOf(s.a, s.alpha, 'Claire')).toMatchObject({ capacity: 4, updated_by: 'Lou' });
    expect(await financeRow(s.a, s.alpha, 'Claire')).toMatchObject({ capacity: 4, ignored: 0, cell: { load: 3, overload: false } });
    expect(sharedOf(s.a, 'Claire')).toBeUndefined();
    expect(await sharedClaire(s.a)).toMatchObject({ capacity: null });

    // C2 — copie réduite : Bob ne lit qu'Alpha. État initial réduit : ni la capacité de Beta (posée avant le passage
    // en équipe), ni aucune ligne de Beta ; capacité d'Alpha et capacité partagée (portée espace) présentes.
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 8 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    const c = (await s.join('C', s.bob.id)).x;
    expect(capacityOf(c, s.beta, 'Claire')).toBeUndefined();
    expect(c.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM finance_capacities WHERE project_id <> ?', s.alpha)!.n).toBe(0);
    expect(capacityOf(c, s.alpha, 'Claire')).toMatchObject({ capacity: 4 });
    expect(sharedOf(c, 'Claire')).toMatchObject({ capacity: 8 });
    // Tirage : capacité de Beta modifiée sur A — remise à B (Lou lit Beta), jamais à C ; celle d'Alpha remise aux deux.
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    await s.a.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 5 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2 });
    expect(await c.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    expect(capacityOf(c, s.beta, 'Claire')).toBeUndefined();
    expect(capacityOf(c, s.alpha, 'Claire')).toMatchObject({ capacity: 5 });
    expect(c.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'finance.capacity_set' AND project_id = ?`, s.beta)!.n).toBe(0);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 3, receivedFailed: 0 });
    expect(capacityOf(s.b, s.beta, 'Claire')).toMatchObject({ capacity: 3 });
    identical(s.p, s.a, s.b);

    // Copie partielle (Tia : actions d'Alpha seulement) : aucune capacité d'Alpha ni de Beta ; capacité partagée seule.
    const t = (await s.join('T', s.tia.id)).x;
    expect(t.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM finance_capacities')!.n).toBe(0);
    await s.a.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 6 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await t.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(t.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM finance_capacities')!.n).toBe(0);
    expect(sharedOf(t, 'Claire')).toMatchObject({ capacity: 8 });
  });

  it('C3 + C4 : lecture seule refusée sur le poste et au point ; droit retiré hors ligne : refus présenté, capacité visée identifiée, point inchangé', async () => {
    const s = await chain();
    const bob = await s.join('C', s.bob.id);
    const c = bob.x;
    // Poste de Bob : refus avant toute écriture, rien au journal (jamais une écriture locale non synchronisée).
    await expect(c.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 9 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(c.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 9 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(c.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE method LIKE '%.setCapacity'`)!.n).toBe(0);

    // Envoi direct au point (hors du client) sous le jeton et le nœud de Bob : refusé, rien d'appliqué.
    const forged = (n: number, method: string, params: Record<string, unknown>) => ({
      id: `01990000-0000-7000-8000-0000000c0a${n}0`,
      method,
      params,
      createdIds: [],
      baseRevs: {},
      accountId: s.bob.id,
      accountName: 'Bob',
      hlc: formatHlc({ wall: Date.now(), counter: n, node: bob.node }),
      at: new Date().toISOString(),
      node: bob.node,
    });
    const res = await fetch(`${s.url}/v1/ops`, {
      method: 'POST',
      headers: { authorization: `Bearer ${bob.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        node: bob.node,
        ops: [forged(1, 'finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 9 }), forged(2, 'portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 9 })],
      }),
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { results: unknown[] }).results).toEqual([
      expect.objectContaining({ status: 'refused', code: 'FORBIDDEN' }),
      expect.objectContaining({ status: 'refused', code: 'FORBIDDEN' }),
    ]);
    expect(capacityOf(s.p, s.alpha, 'Claire')).toBeUndefined();
    expect(sharedOf(s.p, 'Claire')).toMatchObject({ capacity: 6 });

    // C4 — Lou écrit hors ligne ; A remplace son rôle par « Lecture » (portée inchangée : aucun réalignement).
    await s.b.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 7 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
    const roAssign = await s.a.call('access.assign', { accountId: s.lou.id, roleId: s.ro.id, scope: { kind: 'workspace' } });
    await s.a.call('access.unassign', { id: s.louRw.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const run = await s.b.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0, refused: 2 });
    const refused = (await s.b.call('sync.journal')).entries.filter((e) => e.state === 'refused');
    expect(refused.map((e) => [e.method, e.error?.code]).sort()).toEqual([
      ['finance.setCapacity', 'FORBIDDEN'],
      ['portfolio.setCapacity', 'FORBIDDEN'],
    ]);
    // Refus présentés comme conflits « droit retiré », avec la capacité visée : (projet, ressource) pour la finance,
    // (ressource, unité, période) pour la capacité partagée ; projet rattaché ; texte lisible. Choix qui fonctionnent :
    // « renvoyer ma saisie » (droit rendu) ou « prendre acte » (la saisie reste sur ce poste, non synchronisée).
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((x) => [x.kind, x.entityKind, x.entityId, x.projectId]).sort()).toEqual([
      ['right-removed', 'finance_capacity', `${s.alpha}:Claire`, s.alpha],
      ['right-removed', 'portfolio_capacity', 'Claire:j:week', null],
    ]);
    for (const x of conflicts) expect(x.choices).toEqual(['mine', 'acknowledge']);
    const finance = conflicts.find((x) => x.entityKind === 'finance_capacity')!;
    const shared = conflicts.find((x) => x.entityKind === 'portfolio_capacity')!;
    expect(finance.message).toContain('Projet « Alpha »');
    expect(finance.message).toContain('Capacité de Claire : 7');
    expect(finance.message).toContain('Votre saisie reste sur ce poste, non synchronisée');
    expect(shared.message).toContain('Capacité partagée de Claire : 7 j par semaine');
    // Point et A inchangés ; la saisie de Lou reste sur son poste (refus conservé et présenté, limite C3).
    expect(capacityOf(s.p, s.alpha, 'Claire')).toBeUndefined();
    expect(sharedOf(s.p, 'Claire')).toMatchObject({ capacity: 6 });
    expect(capacityOf(s.a, s.alpha, 'Claire')).toBeUndefined();
    expect(capacityOf(s.b, s.alpha, 'Claire')).toMatchObject({ capacity: 7 });
    // Entités gardées tant que leur conflit est ouvert (renvoi possible), et seulement pour elles.
    const opEntities = () => s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_state WHERE key LIKE 'op-entity:%'`)!.n;
    expect(opEntities()).toBe(2);

    // « Renvoyer » tant que le droit reste retiré sur ce poste : refus des faits, rien d'envoyé, conflit ouvert.
    await expect(s.b.call('sync.resolveConflict', { id: shared.id, choice: 'mine' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)!.n).toBe(0);
    expect((await s.b.call('sync.conflicts')).length).toBe(2);

    // Droit rendu (A) une heure plus tard ; B le reçoit. « Renvoyer ma saisie » : l'écriture d'origine est refaite par
    // une saisie ordinaire, mêmes paramètres ; la valeur est déjà celle de ce poste (7), et la saisie est captée quand même
    // (`setCapacity` : heure et auteur de cette saisie, ligne réécrite). Trois espaces identiques ensuite
    // (capacités, heure et auteur de la dernière saisie compris : ceux du renvoi, partout).
    clock.at += 3_600_000 - 60_000;
    const rw = (await s.a.call('access.roles')).find((r) => r.name === 'Lecture et écriture')!;
    await s.a.call('access.assign', { accountId: s.lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
    await s.a.call('access.unassign', { id: roAssign.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    for (const x of [finance, shared]) expect(await s.b.call('sync.resolveConflict', { id: x.id, choice: 'mine' })).toMatchObject({ state: 'resolved', resolution: 'mine' });
    expect(s.b.requireSession().db.all<{ method: string; params: string }>(`SELECT method, params FROM sync_ops WHERE state = 'pending' ORDER BY local_seq`).map((r) => [r.method, JSON.parse(r.params)])).toEqual([
      ['finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 7 }],
      ['portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 }],
    ]);
    expect(opEntities()).toBe(2);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 2, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    const resentAt = new Date(clock.at - 1000).toISOString();
    for (const x of [s.p, s.a, s.b]) {
      expect(capacityOf(x, s.alpha, 'Claire')).toMatchObject({ capacity: 7, unit: 'j', period: 'week', updated_by: 'Lou' });
      expect(sharedOf(x, 'Claire')).toMatchObject({ capacity: 7, updated_by: 'Lou' });
      expect(x.requireSession().db.get<{ at: string }>('SELECT updated_at AS at FROM portfolio_capacities WHERE resource = ?', 'Claire')!.at).toBe(resentAt);
    }
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect(opEntities()).toBe(0);
  });

  /** Droit d'écriture de Lou retiré pendant qu'il pose hors ligne la capacité partagée (7), puis rendu. */
  async function rightRemovedChain() {
    const s = await chain();
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
    const ro = await s.a.call('access.assign', { accountId: s.lou.id, roleId: s.ro.id, scope: { kind: 'workspace' } });
    await s.a.call('access.unassign', { id: s.louRw.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    const [conflict] = await s.b.call('sync.conflicts');
    const rw = (await s.a.call('access.roles')).find((r) => r.name === 'Lecture et écriture')!;
    const restore = async () => {
      await s.a.call('access.assign', { accountId: s.lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
      await s.a.call('access.unassign', { id: ro.id });
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
      expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    };
    return { ...s, conflict: conflict!, restore };
  }

  it('C11 : droit retiré puis rendu — « prendre acte » garde l’écart sur ce poste, visible au journal ; renvoi refusé si la valeur a changé depuis', async () => {
    const s = await rightRemovedChain();
    // Valeur reçue du point depuis la saisie refusée (Camille pose 9) : « renvoyer » réécrirait au point une valeur plus
    // récente que la saisie de Lou, qu'il n'a pas vue — refusé des faits, rien d'envoyé.
    await s.restore();
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 9 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    expect(sharedOf(s.b, 'Claire')).toMatchObject({ capacity: 9 });
    await expect(s.b.call('sync.resolveConflict', { id: s.conflict.id, choice: 'mine' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('a changé depuis votre saisie') });
    expect(s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)!.n).toBe(0);
    identical(s.p, s.a, s.b);
    // « Prendre acte » : conflit clos ; le refus reste présenté au journal du poste.
    await s.b.call('sync.resolveConflict', { id: s.conflict.id, choice: 'acknowledge' });
    expect((await s.b.call('sync.journal')).entries.filter((e) => e.state === 'refused').map((e) => [e.method, e.error?.code])).toEqual([['portfolio.setCapacity', 'FORBIDDEN']]);
  });

  // Défaut R6 de la relecture du tour 2 (rouge sur le code du tour 2 : rien n'était capté, `sent: 0`, B gardait 7 et le
  // point 6 sans conflit ni divergence présentée) : après « prendre acte » d'un refus « droit retiré », la saisie de Lou
  // reste sur B (7) quand le point garde 6 ; une fois le droit rendu, une nouvelle saisie de la même valeur est captée
  // (heure et auteur de cette saisie) et envoyée : l'écart se corrige par une saisie ordinaire.
  it('C11b : « prendre acte », droit rendu, nouvelle saisie de la même valeur — captée, envoyée, trois espaces identiques', async () => {
    const s = await rightRemovedChain();
    await s.b.call('sync.resolveConflict', { id: s.conflict.id, choice: 'acknowledge' });
    await s.restore();
    expect([sharedOf(s.p, 'Claire')?.capacity, sharedOf(s.b, 'Claire')?.capacity]).toEqual([6, 7]);
    const history = () => s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'portfolio.capacity_set'`)!.n;
    const before = history();
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
    // Rien n'est changé ni inscrit à l'historique ici (même valeur) ; la saisie est captée « à envoyer ».
    expect(history()).toBe(before);
    expect(s.b.requireSession().db.all<{ method: string; params: string }>(`SELECT method, params FROM sync_ops WHERE state = 'pending'`).map((r) => [r.method, JSON.parse(r.params)])).toEqual([
      ['portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 }],
    ]);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(sharedOf(x, 'Claire')).toMatchObject({ capacity: 7, updated_by: 'Lou' });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  /**
   * Méthode du projet Beta migrée sur A en version 1.1.0 et synchronisée, pendant que B, qui n'a pas tiré, pose la
   * capacité de Claire (5, « j par semaine » sur son écran) — sonde R7 de la relecture du tour 2. `unit` : unité de charge
   * de la version 1.1.0 (« h » : le sens de la capacité change ; « j » : migration sans effet sur la capacité).
   */
  async function migratedChain(unit = 'h') {
    const s = await chain();
    const v2 = structuredClone(pilotageSimpleMethod()) as unknown as { version: string; name: string; modules: { finance: { workload: { unit: string } } } };
    v2.version = '1.1.0';
    v2.modules.finance.workload.unit = unit;
    if (unit === 'j') v2.name = `${v2.name} (révisée)`;
    await s.a.call('methods.importDefinition', { definition: v2 as never });
    const project = await s.a.call('projects.get', { id: s.beta });
    await s.a.call('projects.migrate', { id: s.beta, rev: project.project.rev, toVersion: '1.1.0' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    // Écriture sans projet (capacité partagée) au même moment : jamais concernée par la méthode d'un projet.
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 8 });
    return s;
  }
  /** Tables répliquées qui diffèrent, hors `project_migrations` (numéro local `event_seq`, écart préexistant à T6). */
  const differingContent = (p: BackendApp, x: BackendApp) => differingTables(fingerprints(x), fingerprints(p)).filter((t) => t !== 'project_migrations');

  // Défaut R7 de la relecture du tour 2 (rouge sur le code du tour 2 : B envoyé sans conflit, point et A à 5 « h », B à
  // 5 « j » ignorée dans sa charge, aucune divergence présentée).
  it('C12 : méthode du projet migrée sur un autre poste pendant une saisie de capacité — conflit présenté, jamais une capacité réinterprétée ; nouvelle saisie selon la méthode reçue, trois espaces identiques', async () => {
    const s = await migratedChain();
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 1, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    // Point et A : capacité de Beta inchangée (2 j), jamais 5 « h » ; B garde sa saisie (5 j, ignorée sous la méthode
    // migrée), non synchronisée et présentée. Capacité partagée appliquée partout.
    for (const x of [s.p, s.a]) expect(capacityOf(x, s.beta, 'Claire')).toMatchObject({ capacity: 2, unit: 'j', period: 'week' });
    expect(capacityOf(s.b, s.beta, 'Claire')).toMatchObject({ capacity: 5, unit: 'j', period: 'week' });
    for (const x of [s.p, s.a, s.b]) expect(sharedOf(x, 'Claire')).toMatchObject({ capacity: 8 });
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((c) => ({ kind: c.kind, entityKind: c.entityKind, entityId: c.entityId, projectId: c.projectId, fields: c.fields, choices: c.choices }))).toEqual([
      {
        kind: 'same-field',
        entityKind: 'finance_capacity',
        entityId: `${s.beta}:Claire`,
        projectId: s.beta,
        // La capacité saisie (5, saisissable) ; l'unité que le point écrirait pour la même saisie (« h ») contre celle de
        // l'auteur (« j »), présentée sous une clé du contexte, jamais saisie.
        fields: [
          { key: 'capacity', base: 2, mine: 5, theirs: 2 },
          { key: 'context.unit', base: 'j', mine: 'j', theirs: 'h' },
        ],
        choices: ['manual', 'acknowledge'],
      },
    ]);
    expect(conflicts[0]!.message).toContain('autre sens');
    expect(conflicts[0]!.message).toContain('unit : « j » sur votre poste, « h » au point');
    expect(conflicts[0]!.message).toContain('Projet « Beta »');
    expect(conflicts[0]!.message).toContain('aucune écriture reçue du point ne la remplace');
    expect(differingContent(s.p, s.a)).toEqual([]);
    expect(differingContent(s.p, s.b)).toEqual(['finance_capacities']);
    // « Saisir » ne prend jamais une clé du contexte (paramètre inconnu de la méthode) : seule la capacité est saisie.
    expect(await s.b.call('sync.resolveConflict', { id: conflicts[0]!.id, choice: 'manual', values: { capacity: '40', 'context.unit': 'j' } })).toMatchObject({ state: 'resolved' });
    expect(s.b.requireSession().db.all<{ params: string }>(`SELECT params FROM sync_ops WHERE state = 'pending'`).map((r) => JSON.parse(r.params) as unknown)).toEqual([{ projectId: s.beta, resource: 'Claire', capacity: 40 }]);
    // Nouvelle saisie (40) : enregistrée selon la méthode reçue du point (« h »), captée, envoyée, appliquée partout.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    for (const x of [s.a, s.b]) expect(differingContent(s.p, x)).toEqual([]);
    for (const x of [s.p, s.a, s.b]) {
      expect(capacityOf(x, s.beta, 'Claire')).toMatchObject({ capacity: 40, unit: 'h', period: 'week', updated_by: 'Lou' });
      expect(await financeRow(x, s.beta, 'Claire')).toMatchObject({ capacity: 40, ignored: 0 });
    }
  });

  it('C12b : même conflit, « prendre acte » — la saisie reste sur B seulement, ignorée dans sa charge (EC-26) ; une nouvelle saisie rejoint le point', async () => {
    const s = await migratedChain();
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    const [c] = await s.b.call('sync.conflicts');
    await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'acknowledge' });
    // Écart arbitré, et visible dans la charge de chaque espace : capacité de Beta ignorée (saisie en « j » sous une
    // méthode en « h »), 5 j sur B, 2 j au point et sur A — jamais appliquée ni convertie.
    expect((await s.b.call('finance.workload', { projectId: s.beta })).ignoredCapacities).toEqual([{ resource: 'Claire', capacity: 5, unit: 'j', period: 'week' }]);
    for (const x of [s.p, s.a]) expect((await x.call('finance.workload', { projectId: s.beta })).ignoredCapacities).toEqual([{ resource: 'Claire', capacity: 2, unit: 'j', period: 'week' }]);
    expect(differingContent(s.p, s.b)).toEqual(['finance_capacities']);
    // Nouvelle saisie dans l'écran habituel, selon la méthode reçue : appliquée partout.
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 32 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    // A reçoit la capacité partagée de B (premier envoi) et la nouvelle saisie.
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 2, receivedFailed: 0 });
    for (const x of [s.a, s.b]) expect(differingContent(s.p, x)).toEqual([]);
    for (const x of [s.p, s.a, s.b]) expect(capacityOf(x, s.beta, 'Claire')).toMatchObject({ capacity: 32, unit: 'h' });
  });

  it('C12c : migration concurrente qui ne change ni l’unité ni la période — jamais un conflit, trois espaces identiques', async () => {
    const s = await migratedChain('j');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 2, receivedFailed: 0 });
    for (const x of [s.a, s.b]) expect(differingContent(s.p, x)).toEqual([]);
    for (const x of [s.p, s.a, s.b]) expect(capacityOf(x, s.beta, 'Claire')).toMatchObject({ capacity: 5, unit: 'j', period: 'week', updated_by: 'Lou' });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  it('C13 : conflit resté ouvert après une nouvelle saisie synchronisée dans l’écran habituel — « saisir » la même valeur clôt le conflit, trois espaces identiques', async () => {
    const s = await chain();
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1, received: 1 });
    // Lou ressaisit 5 dans l'écran de charge (comme le message le recommande) : captée, envoyée, appliquée.
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    const [c] = await s.b.call('sync.conflicts');
    expect(c!.fields).toEqual([{ key: 'capacity', base: 2, mine: 5, theirs: 3 }]);
    expect(await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'manual', values: { capacity: '5' } })).toMatchObject({ state: 'resolved', resolution: 'manual' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect([capacityOf(s.p, s.beta, 'Claire')?.capacity, capacityOf(s.a, s.beta, 'Claire')?.capacity, capacityOf(s.b, s.beta, 'Claire')?.capacity]).toEqual([5, 5, 5]);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  it('C14 : tirage en échec après le refus — « saisir » refusé tant que ce poste n’a pas reçu la valeur du point (conflit gardé ouvert), puis accepté après réception', async () => {
    const s = await chain();
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    const pull = authority!.pull.bind(authority!);
    let broken = true;
    (authority as unknown as { pull: typeof pull }).pull = async (...args: Parameters<typeof pull>) => {
      if (broken) throw new Error('tirage en panne (essai)');
      return pull(...args);
    };
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: false, refused: 1, received: 0 });
    const [c] = await s.b.call('sync.conflicts');
    for (const v of ['5', '8']) {
      await expect(s.b.call('sync.resolveConflict', { id: c!.id, choice: 'manual', values: { capacity: v } })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('pas encore reçu') });
    }
    expect((await s.b.call('sync.conflicts')).map((x) => x.state)).toEqual(['open']);
    expect(s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)!.n).toBe(0);
    broken = false;
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    expect(await s.b.call('sync.resolveConflict', { id: c!.id, choice: 'manual', values: { capacity: '8' } })).toMatchObject({ state: 'resolved' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    identical(s.p, s.a, s.b);
    expect(capacityOf(s.p, s.beta, 'Claire')).toMatchObject({ capacity: 8 });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  it('C15 : deux saisies hors ligne de la même capacité sur B (5 puis 7), refusées — conflit unique dont « la vôtre » est la dernière saisie', async () => {
    const s = await chain();
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 3 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 2, received: 1 });
    identical(s.p, s.a, s.b);
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((c) => [c.fields, c.choices])).toEqual([[[{ key: 'capacity', base: 6, mine: 7, theirs: 3 }], ['manual', 'acknowledge']]]);
    await s.b.call('sync.resolveConflict', { id: conflicts[0]!.id, choice: 'manual', values: { capacity: '7' } });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    identical(s.p, s.a, s.b);
    expect(sharedOf(s.p, 'Claire')).toMatchObject({ capacity: 7, updated_by: 'Lou' });
  });

  it('C5 : même capacité modifiée hors ligne sur deux postes — conflit présenté sur B, valeur de A gardée, trois espaces identiques ; arbitrage par nouvelle saisie', async () => {
    const s = await chain();
    // Hors ligne des deux côtés, depuis la même base (Beta : 2 j ; partagée : 6 j).
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 4 });
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    identical(s.p, s.a);
    // B : ses deux écritures refusées (conflit), celles de A reçues et appliquées ; rien d'écrasé au point.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 2, received: 2, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, received: 0 });
    identical(s.p, s.a, s.b);
    expect([pair(s.p, s.beta), pair(s.a, s.beta), pair(s.b, s.beta)]).toEqual([
      [3, 4],
      [3, 4],
      [3, 4],
    ]);
    expect(await s.a.call('sync.conflicts')).toEqual([]);
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((x) => ({ kind: x.kind, entityKind: x.entityKind, entityId: x.entityId, projectId: x.projectId, fields: x.fields, choices: x.choices })).sort((x, y) => x.entityKind.localeCompare(y.entityKind))).toEqual([
      { kind: 'same-field', entityKind: 'finance_capacity', entityId: `${s.beta}:Claire`, projectId: s.beta, fields: [{ key: 'capacity', base: 2, mine: 5, theirs: 3 }], choices: ['manual', 'acknowledge'] },
      { kind: 'same-field', entityKind: 'portfolio_capacity', entityId: 'Claire:j:week', projectId: null, fields: [{ key: 'capacity', base: 6, mine: 7, theirs: 4 }], choices: ['manual', 'acknowledge'] },
    ]);
    const finance = conflicts.find((x) => x.entityKind === 'finance_capacity')!;
    const shared = conflicts.find((x) => x.entityKind === 'portfolio_capacity')!;
    expect(finance.message).toContain('Projet « Beta »');
    expect(finance.message).toContain('Capacité de Claire : 5');
    expect(finance.message).toContain('La valeur du point est appliquée sur ce poste à la réception.');
    expect(shared.message).toContain('Capacité partagée de Claire : 7 j par semaine (au lieu de 6)');
    // L'historique du point garde la valeur de A, jamais celle de B (refusée) ; journal de B : refus « CONFLICT ».
    expect(historyOf(s.p, 'finance.capacity_set', `${s.beta}:Claire`)).toEqual([
      ['Camille', 2],
      ['Camille', 3],
    ]);
    expect((await s.b.call('sync.journal')).entries.filter((e) => e.state === 'refused').map((e) => [e.method, e.error?.code]).sort()).toEqual([
      ['finance.setCapacity', 'CONFLICT'],
      ['portfolio.setCapacity', 'CONFLICT'],
    ]);

    // Arbitrage : jamais « garder la mienne » ni « garder celle du point » (aucune écriture d'objet) — refusés.
    await expect(s.b.call('sync.resolveConflict', { id: finance.id, choice: 'mine' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(s.b.call('sync.resolveConflict', { id: finance.id, choice: 'theirs' })).rejects.toMatchObject({ code: 'VALIDATION' });
    // « Saisir » : la valeur de B (5) est refaite par une saisie ordinaire, captée et envoyée ; elle s'applique partout.
    const before = s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)!.n;
    expect(await s.b.call('sync.resolveConflict', { id: finance.id, choice: 'manual', values: { capacity: '5' } })).toMatchObject({ state: 'resolved', resolution: 'manual' });
    expect(s.b.requireSession().db.all<{ method: string; params: string; changes: string }>(`SELECT method, params, changes FROM sync_ops WHERE state = 'pending'`).map((r) => [r.method, JSON.parse(r.params), JSON.parse(r.changes)])).toEqual([
      [
        'finance.setCapacity',
        { projectId: s.beta, resource: 'Claire', capacity: 5 },
        [
          { key: 'capacity', before: 3, after: 5 },
          { key: 'unit', before: 'j', after: 'j' },
          { key: 'period', before: 'week', after: 'week' },
        ],
      ],
    ]);
    expect(before).toBe(0);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    identical(s.p, s.a, s.b);
    expect([pair(s.p, s.beta), pair(s.a, s.beta), pair(s.b, s.beta)]).toEqual([
      [5, 4],
      [5, 4],
      [5, 4],
    ]);
    // « Prendre acte » : la valeur du point (4) reste partout ; plus aucun conflit ouvert.
    await s.b.call('sync.resolveConflict', { id: shared.id, choice: 'acknowledge' });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    identical(s.p, s.a, s.b);
    // Nouvelle saisie égale à la valeur déjà présente partout (défaut R6), sans écriture concurrente : captée (heure et
    // auteur de cette saisie), envoyée, appliquée partout sans conflit ; trois espaces identiques.
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 4 });
    expect(s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)!.n).toBe(1);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(sharedOf(x, 'Claire')).toMatchObject({ capacity: 4, updated_by: 'Lou' });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  it('C6 : en ligne — A pose 11 et synchronise ; B, qui n’a pas tiré, pose 12 et synchronise ; A synchronise : conflit sur B, trois espaces identiques', async () => {
    const s = await chain();
    for (const write of [
      (x: BackendApp, v: number) => x.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: v }),
      (x: BackendApp, v: number) => x.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: v }),
    ]) {
      await write(s.a, 11);
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
      identical(s.p, s.a);
      await write(s.b, 12);
      expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, received: 1, receivedFailed: 0 });
      identical(s.p, s.a, s.b);
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, received: 0 });
      identical(s.p, s.a, s.b);
      expect((await s.b.call('sync.journal')).divergences ?? []).toEqual([]);
    }
    expect([capacityOf(s.p, s.alpha, 'Claire')?.capacity, capacityOf(s.a, s.alpha, 'Claire')?.capacity, capacityOf(s.b, s.alpha, 'Claire')?.capacity]).toEqual([11, 11, 11]);
    expect([sharedOf(s.p, 'Claire')?.capacity, sharedOf(s.a, 'Claire')?.capacity, sharedOf(s.b, 'Claire')?.capacity]).toEqual([11, 11, 11]);
    expect((await s.b.call('sync.conflicts')).map((x) => [x.entityKind, x.fields]).sort()).toEqual([
      ['finance_capacity', [{ key: 'capacity', base: null, mine: 12, theirs: 11 }]],
      ['portfolio_capacity', [{ key: 'capacity', base: 6, mine: 12, theirs: 11 }]],
    ]);
    expect(await s.a.call('sync.conflicts')).toEqual([]);
    // La charge affichée sur B est celle du point (capacité 11 appliquée).
    expect(await financeRow(s.b, s.alpha, 'Claire')).toMatchObject({ capacity: 11, ignored: 0, cell: { load: 3, overload: false } });
    // Sonde P4 de la relecture : ressaisir sur B la valeur affichée (celle du point) est captée et envoyée (défaut R6) ;
    // rien n'est écrasé (même valeur), heure et auteur de cette saisie partout.
    await s.b.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 11 });
    expect(s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)!.n).toBe(1);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    identical(s.p, s.a, s.b);
    expect(capacityOf(s.p, s.alpha, 'Claire')).toMatchObject({ capacity: 11, updated_by: 'Lou' });
  });

  it('C7 : retrait contre modification, dans les deux sens — conflit présenté, valeur du point gardée, trois espaces identiques', async () => {
    const s = await chain();
    // A retire la capacité de Beta (base 2) ; B la modifie (5).
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: null });
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    // A modifie la capacité partagée (base 6 → 9) ; B la retire.
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 9 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: null });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 2, received: 2, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    identical(s.p, s.a, s.b);
    expect([pair(s.p, s.beta), pair(s.a, s.beta), pair(s.b, s.beta)]).toEqual([
      [null, 9],
      [null, 9],
      [null, 9],
    ]);
    // Finance : capacité, unité et période retirées au point, toutes trois présentées ; seule la capacité se saisit.
    expect((await s.b.call('sync.conflicts')).map((x) => [x.entityKind, x.fields, x.choices]).sort()).toEqual([
      [
        'finance_capacity',
        [
          { key: 'capacity', base: 2, mine: 5, theirs: null },
          { key: 'unit', base: 'j', mine: 'j', theirs: null },
          { key: 'period', base: 'week', mine: 'week', theirs: null },
        ],
        ['manual', 'acknowledge'],
      ],
      ['portfolio_capacity', [{ key: 'capacity', base: 6, mine: null, theirs: 9 }], ['manual', 'acknowledge']],
    ]);
    // Arbitrage par nouvelle saisie d'un retrait (valeur vide) : envoyé, appliqué partout.
    const shared = (await s.b.call('sync.conflicts')).find((x) => x.entityKind === 'portfolio_capacity')!;
    await s.b.call('sync.resolveConflict', { id: shared.id, choice: 'manual', values: { capacity: '' } });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    identical(s.p, s.a, s.b);
    expect([pair(s.p, s.beta), pair(s.a, s.beta), pair(s.b, s.beta)]).toEqual([
      [null, null],
      [null, null],
      [null, null],
    ]);
  });

  it('C8 : valeur changée puis remise à sa base sur A, modifiée sur B ; poste d’une version antérieure (opération sans changements) — conflit présenté, trois espaces identiques', async () => {
    const s = await chain();
    // A : 2 → 3 → 2 (retour à la base) ; B : 2 → 5. Une écriture concurrente reste un conflit (option prudente).
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 2 });
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    // A et B, postes d'une version antérieure : leurs opérations partent sans les changements de l'auteur (base de B
    // inconnue) — conflit sur la seule concurrence, clés écrites par A lues par le point dans son propre rejeu.
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 4 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
    for (const x of [s.a, s.b]) x.requireSession().db.run(`UPDATE sync_ops SET changes = NULL WHERE method = 'portfolio.setCapacity' AND state = 'pending'`);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 3 });
    // Clés écrites gardées par le point (`op-keys:<opération>`) : présentes pour les trois opérations de A, lues par le
    // point dans les événements de son propre rejeu (connues même pour un poste qui n'envoie pas ses changements).
    // Celles des deux écritures de la capacité du projet sont retirées ici pour figurer un journal écrit par une version
    // antérieure du point : repli sur les changements de l'auteur (A les envoie). Opération sans clés gardées ni
    // changements de l'auteur : essai C18 (appliquée comme avant).
    const pdb = s.p.requireSession().db;
    expect(pdb.all<{ value: string }>(`SELECT value FROM sync_state WHERE key LIKE 'op-keys:%'`).map((r) => JSON.parse(r.value) as unknown).sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)))).toEqual([
      { [`${s.beta}:Claire`]: ['capacity', 'period', 'unit'] },
      { [`${s.beta}:Claire`]: ['capacity', 'period', 'unit'] },
      { 'Claire:j:week': ['capacity'] },
    ]);
    pdb.run(`DELETE FROM sync_state WHERE key LIKE 'op-keys:%' AND instr(value, ?) > 0`, s.beta);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 2, received: 3, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    identical(s.p, s.a, s.b);
    expect([pair(s.p, s.beta), pair(s.a, s.beta), pair(s.b, s.beta)]).toEqual([
      [2, 4],
      [2, 4],
      [2, 4],
    ]);
    expect((await s.b.call('sync.conflicts')).map((x) => [x.entityKind, x.fields]).sort()).toEqual([
      ['finance_capacity', [{ key: 'capacity', base: 2, mine: 5, theirs: 2 }]],
      ['portfolio_capacity', [{ key: 'capacity', base: null, mine: 7, theirs: 4 }]],
    ]);
  });

  it('C9 : ressource au nom long — identifiant d’entité borné dans le conflit, synchronisation lisible ; écritures non concurrentes jamais refusées', async () => {
    const s = await chain();
    const long = `Équipe d’exploitation des serveurs ${'x'.repeat(150)}`;
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: long, capacity: 3 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: long, capacity: 4 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1, received: 1 });
    identical(s.p, s.a, s.b);
    const [conflict] = await s.b.call('sync.conflicts');
    expect(conflict!.entityId.length).toBeLessThanOrEqual(64);
    expect(conflict!.entityId.startsWith(`${s.beta}:Équipe`)).toBe(true);
    expect(conflict!.fields).toEqual([{ key: 'capacity', base: null, mine: 4, theirs: 3 }]);
    // Après réception, une nouvelle écriture de B (base à jour) n'est jamais concurrente : appliquée.
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: long, capacity: 6 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    // Écritures de deux postes sur deux capacités différentes : jamais un conflit.
    await s.a.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 1 });
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 8 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    identical(s.p, s.a, s.b);
    expect((await s.b.call('sync.conflicts')).length).toBe(1);
  });

  /**
   * Même capacité posée à la même valeur sur A et B, hors ligne, puis A, B et A synchronisent. `order` : quel poste
   * écrit le premier dans le temps (une seconde d'écart) — A, qui synchronise d'abord, ou B.
   */
  async function sameValueChain(order: 'a-first' | 'b-first') {
    const s = await chain();
    const [first, second] = order === 'a-first' ? [s.a, s.b] : [s.b, s.a];
    await first.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 11 });
    await first.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 9 });
    clock.at += 1000;
    await second.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 11 });
    await second.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 9 });
    clock.at += 1000;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    // B : ses saisies, égales à la valeur que le point vient d'appliquer pour A (écriture concurrente de la même entité),
    // refusées sans conflit — jamais rejouées au point après celles de A (quatrième tour, sondes Z3 et Z3b).
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 2, received: 2, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, received: 0 });
    return s;
  }

  // Défaut C10 (relecture de la fiche, rouge sur le code du tour 2 : `setCapacity` sortait tôt sur valeur égale, au point
  // comme au rejeu ; B gardait son heure et « modifié par Lou » quand le point et A disaient « par Camille »). Règle du
  // quatrième tour (relecture du troisième, sondes Z3 et Z3b ; « le plus récent des deux » ne valait que pour une suite
  // d'écritures égales) : une saisie égale à la valeur du point, concurrente d'une écriture d'un autre poste sur la même
  // entité, est refusée sans conflit ; toute écriture appliquée pose l'heure et l'auteur de son opération — heure et
  // auteur de la saisie appliquée la dernière dans l'ordre du point, partout, dans les deux ordres d'heure.
  for (const order of ['a-first', 'b-first'] as const) {
    it(`C10 (${order === 'a-first' ? 'A écrit la première' : 'B écrit la première'}) : même valeur posée sur deux postes — jamais un conflit, trois espaces identiques, heure et auteur de la saisie appliquée par le point compris`, async () => {
      const s = await sameValueChain(order);
      identical(s.p, s.a, s.b);
      for (const x of [s.p, s.a, s.b]) {
        expect(capacityOf(x, s.beta, 'Claire')).toMatchObject({ capacity: 11, unit: 'j', period: 'week', updated_by: 'Camille' });
        expect(sharedOf(x, 'Claire')).toMatchObject({ capacity: 9, updated_by: 'Camille' });
      }
      expect(financeLine(s.b, s.beta)).toEqual(financeLine(s.p, s.beta));
      expect(sharedLine(s.b)).toEqual(sharedLine(s.p));
      expect(await s.a.call('sync.conflicts')).toEqual([]);
      expect(await s.b.call('sync.conflicts')).toEqual([]);
      const refused = (await s.b.call('sync.journal')).entries.filter((e) => e.state === 'refused');
      expect(refused.map((e) => e.error?.message.startsWith('Même valeur déjà au point'))).toEqual([true, true]);
    });
  }

  it('A1 : date d’un jalon et rôle de projet écrits sur deux postes (`phases.plan`, `phases.assignRole`) — conflit présenté, trois espaces identiques ; clé différente : appliquée', async () => {
    const s = await chain({ audit: true });
    const planned = (x: BackendApp, phase: string) => x.requireSession().db.get<{ planned_end: string | null }>('SELECT planned_end FROM project_phases WHERE project_id = ? AND phase_key = ?', s.gamma, phase)?.planned_end ?? null;
    const chef = (x: BackendApp) => (JSON.parse(x.requireSession().db.get<{ r: string | null }>('SELECT role_assignments AS r FROM projects WHERE id = ?', s.gamma)?.r ?? '{}') as Record<string, { person: string }>).chef?.person ?? null;
    // En ligne : A planifie le jalon du cadrage et nomme le chef de projet, puis synchronise.
    await s.a.call('phases.plan', { projectId: s.gamma, phaseKey: 'cadrage', plannedEnd: '2026-11-02' });
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Camille' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    identical(s.p, s.a);
    // B, qui n'a pas tiré : même jalon et même rôle, autres valeurs ; et le jalon d'une autre phase (clé différente).
    await s.b.call('phases.plan', { projectId: s.gamma, phaseKey: 'cadrage', plannedEnd: '2026-11-16' });
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Lou' });
    await s.b.call('phases.plan', { projectId: s.gamma, phaseKey: 'realisation', plannedEnd: '2027-01-15' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 2, received: 2, receivedFailed: 0 });
    identical(s.p, s.b);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect([planned(x, 'cadrage'), planned(x, 'realisation'), chef(x)]).toEqual(['2026-11-02', '2027-01-15', 'Camille']);
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((c) => ({ kind: c.kind, entityKind: c.entityKind, entityId: c.entityId, projectId: c.projectId, fields: c.fields, choices: c.choices })).sort((x, y) => x.fields[0]!.key.localeCompare(y.fields[0]!.key))).toEqual([
      { kind: 'same-field', entityKind: 'project', entityId: s.gamma, projectId: s.gamma, fields: [{ key: 'phases.cadrage.plannedEnd', base: null, mine: '2026-11-16', theirs: '2026-11-02' }], choices: ['acknowledge'] },
      { kind: 'same-field', entityKind: 'project', entityId: s.gamma, projectId: s.gamma, fields: [{ key: 'roles.chef', base: null, mine: 'Lou', theirs: 'Camille' }], choices: ['acknowledge'] },
    ]);
    expect(await s.a.call('sync.conflicts')).toEqual([]);
  });

  // DÉFAUT OUVERT préexistant (audit, sonde R4 de la relecture ; correctif dans `core/phases.ts` décrit au rapport) : la
  // détection générique tient les changements par clé de l'événement pour la description complète de l'écriture. Le
  // compte associé à un rôle (`accountId`) n'y figure pas (seule la personne : clé `roles.<clé>`) : même personne, compte
  // différent sur A et B — aucun conflit, B garde son compte quand le point et A gardent celui de A. Attente cible.
  it('A6 (défaut corrigé, tranche S1 de COLLAB-S1-ROLES) : rôle de projet, même personne, compte associé différent sur A et B — trois espaces identiques', async () => {
    const s = await chain({ audit: true });
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire', accountId: s.camille.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire', accountId: s.lou.id });
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
  });

  // LIMITE DU MÉCANISME GÉNÉRIQUE (relecture de la fiche, sonde RV1 ; correctif décrit au rapport, hors de ce périmètre :
  // `core/phases.ts`) : deux écritures de clés différentes sur la même ligne — A nomme le chef, B, qui n'a pas tiré, le
  // commanditaire. Aucune clé commune : aucun conflit (règle 1), à raison, et les mêmes rôles partout. Mais le module
  // réécrit la colonne JSON des rôles entière (`role_assignments`, absente telle quelle des changements de l'événement,
  // qui ne décrivent que `roles.<clé>`) : le point applique A puis B, B applique B puis A ; constat [V] : point et A
  // `{chef, sponsor}`, B `{sponsor, chef}` — même contenu, texte différent, empreintes de `projects` différentes sans
  // conflit ni divergence présentée. Toute colonne absente des changements échappe au mécanisme générique (heure et
  // auteur d'une ligne, compte associé : A6). Correctif proposé (`core/phases.ts`) : écrire la colonne en JSON à clés
  // triées, indépendant de l'ordre des rejeux. Attente cible.
  it('RV1 (limite corrigée, tranche S1 de COLLAB-S1-ROLES) : A nomme le chef, B le commanditaire du même projet — aucun conflit et trois espaces identiques', async () => {
    const s = await chain({ audit: true });
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Camille' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    clock.at += 1000;
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'sponsor', person: 'Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, received: 1 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    identical(s.p, s.a, s.b);
  });

  /** Référence de base capturée sur A (synchronisée), puis jalon et rôle du même projet écrits sur B, qui n'a pas tiré. */
  async function baselineChain() {
    const s = await chain({ audit: true });
    await s.a.call('baselines.capture', { projectId: s.gamma, label: 'Référence initiale' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('phases.plan', { projectId: s.gamma, phaseKey: 'cadrage', plannedEnd: '2026-11-16' });
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Lou' });
    return s;
  }

  it('A4 : écriture concurrente du même projet qui ne touche pas la clé (référence de base capturée sur A, jalon planifié sur B) — jamais un conflit, mêmes jalons et rôles partout', async () => {
    const s = await baselineChain();
    // L'événement de la référence de base ne porte aucun changement par clé : il ne touche ni jalon ni rôle. Refuser
    // l'écriture de B laisserait sa date sur son poste seulement (aucune opération reçue ne la réécrit) : divergence.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0, received: 1, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 2, receivedFailed: 0 });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    // Toutes les tables répliquées identiques, sauf la référence elle-même (défaut préexistant du rejeu de
    // `baselines.capture`, essai A5 ci-dessous).
    const ref = fingerprints(s.p);
    for (const x of [s.a, s.b]) expect(differingTables(fingerprints(x), ref).filter((t) => t !== 'project_baselines')).toEqual([]);
  });

  // Défaut corrigé (tranche S3 de COLLAB-S3-REFERENCES) : `baselines.capture` se journalise sous `baselines.apply`, qui porte
  // l'instantané tel que l'auteur l'a vu ; le rejeu l'écrit sans le recalculer. Avant, B, qui avait planifié son jalon
  // avant de recevoir la référence de A, en gardait un autre instantané que le point et A.
  it('A5 (défaut corrigé, tranche S3 de COLLAB-S3-REFERENCES) : référence de base capturée sur A pendant qu’un jalon est planifié sur B — même référence partout', async () => {
    const s = await baselineChain();
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
  });

  // DÉFAUTS OUVERTS (audit, correctif dans le module des réunions décrit au rapport) : les événements des réunions ne
  // portent pas leurs changements par clé, et l'entité notifiée est la réunion, pas le point d'ordre du jour ; le
  // mécanisme générique n'a rien à comparer. Constat [V] au moment de l'essai : l'écriture de B est appliquée sans
  // conflit par-dessus celle de A au point, puis B rejoue celle de A par-dessus la sienne ; B diverge. Attentes cibles.
  it('A2 (défaut corrigé, tranche S2 de COLLAB-S2-REUNIONS) : point d’ordre du jour modifié sur deux postes (`meetings.updateAgendaPoint`) — conflit présenté, trois espaces identiques', async () => {
    const s = await chain({ audit: true });
    await s.a.call('meetings.updateAgendaPoint', { id: s.agendaPoint, notes: 'Notes de Camille' });
    await s.a.call('sync.syncNow');
    await s.b.call('meetings.updateAgendaPoint', { id: s.agendaPoint, notes: 'Notes de Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    await s.a.call('sync.syncNow');
    expect((await s.b.call('sync.conflicts')).length).toBe(1);
    identical(s.p, s.a, s.b);
  });

  it('A3 (défaut corrigé, tranche S2 de COLLAB-S2-REUNIONS) : notes générales d’une réunion modifiées sur deux postes (`meetings.updateNotes`) — conflit présenté, trois espaces identiques', async () => {
    const s = await chain({ audit: true });
    await s.a.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Camille' });
    await s.a.call('sync.syncNow');
    await s.b.call('meetings.updateNotes', { meetingId: s.meeting, generalNotes: 'Séance de Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    await s.a.call('sync.syncNow');
    expect((await s.b.call('sync.conflicts')).length).toBe(1);
    identical(s.p, s.a, s.b);
  });

  // LIMITE CONNUE L2 (conception COLLAB_CONFLITS §8, décision Q8 d'ORCH ; responsable : port au retour de `sd` T0p, forme P) :
  // deux points différents de la même réunion écrits sur deux postes — aucun conflit, aucun contenu perdu, mais « modifié
  // le / par » de la réunion (`meeting_details.updated_at/updated_by`) diffère : le point applique A puis B, B rejoue B
  // puis A. Cet essai passera à `it` quand T0p livrera ; ne pas le corriger dans le module des réunions.
  it.fails('L2 (limite connue, responsable : port au retour de `sd` T0p) : deux points de la même réunion écrits sur deux postes — contenus identiques, mais heure et auteur de la réunion différents entre B et le point', async () => {
    const s = await chain({ audit: true });
    const second = (await s.a.call('meetings.addAgendaPoint', { meetingId: s.meeting, title: 'Budget' })).id;
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    await s.a.call('meetings.updateAgendaPoint', { id: s.agendaPoint, notes: 'Notes de Camille' });
    await s.a.call('sync.syncNow');
    clock.at += 1000;
    await s.b.call('meetings.updateAgendaPoint', { id: second, notes: 'Notes de Lou' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await s.a.call('sync.syncNow');
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    identical(s.p, s.a, s.b);
  });
});

/** Permissions d'un rôle (nombre), lues dans la table répliquée d'un espace. */
const permissionsOf = (x: BackendApp, name: string) => (JSON.parse(x.requireSession().db.get<{ p: string }>('SELECT permissions AS p FROM access_roles WHERE name = ?', name)?.p ?? '[]') as unknown[]).length;

describe('T6, troisième tour — relecture du second tour (règle « autre sens », saisies identiques, clés inconnues)', () => {
  // Défaut MAJEUR de la relecture du second tour (sondes S4 et S6). Rouge sur le code du second tour : refus `CONFLICT`
  // (clé `context.permissions`, seul « Prendre acte » offert), puis `access_roles` différente entre A et le point sans
  // conflit ni divergence présentée. Cause : la règle 2 (« rejeu d'un autre sens ») comparait les textes rendus des
  // permissions, qui citent le nom du projet renommé entre-temps sur B. Elle ne vaut plus que pour les valeurs relues dans
  // le contexte (clés qui ne sont pas des paramètres de l'opération : unité et période d'une capacité).
  it('R1 (sonde S4) : projet renommé sur B ; sur A, sans tirer, permission sur ce projet ajoutée à un rôle — appliquée, aucun conflit, empreintes identiques', async () => {
    const s = await chain();
    const project = await s.b.call('projects.get', { id: s.beta });
    await s.b.call('projects.update', { id: s.beta, rev: project.project.rev, name: 'Beta renommé' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    const role = (await s.a.call('access.roles')).find((r) => r.name === 'Lecture')!;
    await s.a.call('access.updateRole', { id: role.id, rev: role.rev, permissions: [...role.permissions, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: s.beta } }] as never });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, received: 1, receivedFailed: 0 });
    expect(await s.a.call('sync.conflicts')).toEqual([]);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect([s.p, s.a, s.b].map((x) => permissionsOf(x, 'Lecture'))).toEqual([2, 2, 2]);
    expect((await s.a.call('sync.journal')).divergences ?? []).toEqual([]);
  });

  // Audit (consigne du troisième tour) : écritures captées d'entités qui ne sont pas des objets dont les changements
  // portent une valeur rendue ou dérivée d'une autre donnée (textes des permissions citant un projet ; attribution
  // « compte — rôle — portée » ; libellés du rôle de projet et du jalon dans le résumé ; résumé d'une capacité), faites
  // sur A sans tirer pendant que B renomme les trois projets. Aucune ne doit donner de conflit ; espaces identiques ensuite.
  // Rouge sur le code du second tour (la première permission ajoutée au rôle « Lecture » sur Alpha y était refusée).
  it('R1 (audit des valeurs rendues ou dérivées) : écritures sur A après des renommages sur B — jamais un faux conflit, empreintes identiques', async () => {
    const s = await chain({ audit: true });
    const betaRole = await s.a.call('access.createRole', { name: 'Projet Beta', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: s.beta } }] as never });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    for (const id of [s.alpha, s.beta, s.gamma]) {
      const pj = await s.b.call('projects.get', { id });
      await s.b.call('projects.update', { id, rev: pj.project.rev, name: `${pj.project.name} (renommé)` });
    }
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 3, refused: 0 });
    const roles = await s.a.call('access.roles');
    const read = roles.find((r) => r.name === 'Lecture')!;
    const actions = roles.find((r) => r.name === 'Actions d’Alpha')!;
    // Rôle sans texte de projet avant, avec après (même départ, autre rendu au point : le cas de la sonde S4).
    await s.a.call('access.updateRole', { id: read.id, rev: read.rev, permissions: [...read.permissions, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: s.alpha } }] as never });
    // Rôle dont les textes citent Alpha avant et après.
    await s.a.call('access.updateRole', { id: actions.id, rev: actions.rev, permissions: [...actions.permissions, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: s.alpha } }] as never });
    // Attribution retirée (texte : compte, rôle, projet Alpha) ; rôle supprimé (textes : projet Beta).
    const bobAssignment = (await s.a.call('access.assignments')).find((x) => x.accountId === s.bob.id)!;
    await s.a.call('access.unassign', { id: bobAssignment.id });
    await s.a.call('access.deleteRole', { id: betaRole.id, rev: (await s.a.call('access.roles')).find((r) => r.id === betaRole.id)!.rev });
    // Rôle de projet et jalon de Gamma (libellés dans le résumé), capacités (résumé ; unité et période relues dans la
    // méthode, inchangée).
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Camille' });
    await s.a.call('phases.plan', { projectId: s.gamma, phaseKey: 'cadrage', plannedEnd: '2026-11-02' });
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 4 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 8, refused: 0, received: 3, receivedFailed: 0 });
    expect(await s.a.call('sync.conflicts')).toEqual([]);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 8, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect([s.p, s.a, s.b].map((x) => [permissionsOf(x, 'Lecture'), permissionsOf(x, 'Actions d’Alpha'), permissionsOf(x, 'Projet Beta')])).toEqual([
      [2, 2, 0],
      [2, 2, 0],
      [2, 2, 0],
    ]);
  });

  // Sondes S3 et S8 de la relecture du second tour. Rouge sur le code du second tour : la saisie identique de B, rejouée
  // au point après celles de A, y prenait l'heure et l'auteur (« le plus récent ») ; B, qui rejoue ensuite celles de A
  // après la sienne, gardait ceux de A : `finance_capacities` et `portfolio_capacities` différentes, sans conflit.
  it('C17 (sondes S3, S8) : A pose 2 → 5 → 2 ; B, sans tirer, ressaisit 2 — saisie identique refusée sans conflit au point, B s’y aligne : heure et auteur identiques partout', async () => {
    const s = await chain();
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
    clock.at += 1000;
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 2 });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 6 });
    clock.at += 1000;
    // B : valeurs déjà présentes ici (2 et 6) saisies de nouveau, plus tard que A.
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 2 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 6 });
    clock.at += 1000;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 4, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 2, received: 4, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 0 });
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) {
      expect(capacityOf(x, s.beta, 'Claire')).toMatchObject({ capacity: 2, updated_by: 'Camille' });
      expect(sharedOf(x, 'Claire')).toMatchObject({ capacity: 6, updated_by: 'Camille' });
    }
    // Refus visibles au journal de B, sans conflit à arbitrer (même valeur partout ; rien d'écrasé).
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    const refused = (await s.b.call('sync.journal')).entries.filter((e) => e.state === 'refused');
    expect(refused.map((e) => [e.method, e.error?.code]).sort()).toEqual([
      ['finance.setCapacity', 'CONFLICT'],
      ['portfolio.setCapacity', 'CONFLICT'],
    ]);
    for (const e of refused) expect(e.error?.message).toContain('Même valeur déjà au point');
  });

  // Défaut latent trouvé au troisième tour (conséquence de R6, rouge sur le code du second tour) : une saisie identique
  // captée sur A, sans événement, n'était connue du point sur aucune entité ; l'écriture concurrente de B, autre valeur,
  // y était appliquée, puis B rejouait celle de A par-dessus la sienne (valeur changée sur B) : B à 2 et 6, point à 9.
  it('C16 : saisie identique sur A (captée sans événement), puis autre valeur sur B qui n’a pas tiré — conflit présenté sur B, valeur de A gardée, trois espaces identiques', async () => {
    const s = await chain();
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 2 });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 6 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    identical(s.p, s.a);
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 9 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 9 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 2, received: 2, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 0 });
    identical(s.p, s.a, s.b);
    expect([pair(s.p, s.beta), pair(s.a, s.beta), pair(s.b, s.beta)]).toEqual([
      [2, 6],
      [2, 6],
      [2, 6],
    ]);
    expect((await s.b.call('sync.conflicts')).map((x) => [x.entityKind, x.fields, x.choices]).sort()).toEqual([
      ['finance_capacity', [{ key: 'capacity', base: 2, mine: 9, theirs: 2 }], ['manual', 'acknowledge']],
      ['portfolio_capacity', [{ key: 'capacity', base: 6, mine: 9, theirs: 6 }], ['manual', 'acknowledge']],
    ]);
  });

  // Sonde S7 de la relecture du second tour. Rouge sur le code du second tour : clés de l'opération concurrente inconnues
  // (journal du point écrit avant sa mise à jour : ni clés gardées, ni changements de l'auteur), tenues pour écrites —
  // conflit qui annonçait « la valeur du point est appliquée sur ce poste », faux (la référence de base n'écrit pas le
  // jalon), et B divergent. Appliquée comme avant la tranche T6 (limite écrite : une écriture concurrente de la même clé
  // appliquée au point avant sa mise à jour, sans changements de son auteur, n'est pas détectée).
  it('C18 (sonde S7) : journal du point antérieur à sa mise à jour, clés concurrentes inconnues — écriture appliquée comme avant, aucun conflit, même jalon partout', async () => {
    const s = await chain({ audit: true });
    await s.a.call('baselines.capture', { projectId: s.gamma, label: 'Référence initiale' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    const pdb = s.p.requireSession().db;
    pdb.run(`DELETE FROM sync_state WHERE key LIKE 'op-keys:%'`);
    expect(pdb.get<{ changes: string | null }>(`SELECT json_extract(op, '$.changes') AS changes FROM sync_authority_log WHERE json_extract(op, '$.method') = 'baselines.capture'`)?.changes ?? null).toBeNull();
    await s.b.call('phases.plan', { projectId: s.gamma, phaseKey: 'cadrage', plannedEnd: '2026-11-16' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, received: 1, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    const planned = (x: BackendApp) => x.requireSession().db.get<{ d: string | null }>('SELECT planned_end AS d FROM project_phases WHERE project_id = ? AND phase_key = ?', s.gamma, 'cadrage')?.d ?? null;
    expect([planned(s.p), planned(s.a), planned(s.b)]).toEqual(['2026-11-16', '2026-11-16', '2026-11-16']);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    // Toutes les tables répliquées identiques, sauf la référence elle-même (défaut préexistant, essai A5).
    const ref = fingerprints(s.p);
    for (const x of [s.a, s.b]) expect(differingTables(fingerprints(x), ref).filter((t) => t !== 'project_baselines')).toEqual([]);
  });

  // Sonde S10 de la relecture du second tour. Rouge sur le code du second tour : la ressaisie identique (sans événement)
  // était présentée en « droit retiré » sur l'entité `portfolio` d'identifiant vide, seul « Prendre acte » offert.
  it('C19 (sonde S10) : droit retiré pendant une saisie puis une ressaisie identique hors ligne — chaque refus nomme la capacité et se renvoie une fois le droit rendu', async () => {
    const s = await chain();
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
    const ro = await s.a.call('access.assign', { accountId: s.lou.id, roleId: s.ro.id, scope: { kind: 'workspace' } });
    await s.a.call('access.unassign', { id: s.louRw.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 2 });
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts.map((c) => [c.kind, c.entityKind, c.entityId, c.projectId, c.choices])).toEqual([
      ['right-removed', 'portfolio_capacity', 'Claire:j:week', null, ['mine', 'acknowledge']],
      ['right-removed', 'portfolio_capacity', 'Claire:j:week', null, ['mine', 'acknowledge']],
    ]);
    for (const c of conflicts) expect(c.message).toContain('Capacité partagée de Claire : 7 j par semaine');
    // Droit rendu : la ressaisie identique est renvoyée (saisie ordinaire, captée), l'autre refus pris acte.
    const rw = (await s.a.call('access.roles')).find((r) => r.name === 'Lecture et écriture')!;
    await s.a.call('access.assign', { accountId: s.lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
    await s.a.call('access.unassign', { id: ro.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    const [latest, first] = await s.b.call('sync.conflicts');
    expect(await s.b.call('sync.resolveConflict', { id: latest!.id, choice: 'mine' })).toMatchObject({ state: 'resolved', resolution: 'mine' });
    await s.b.call('sync.resolveConflict', { id: first!.id, choice: 'acknowledge' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(sharedOf(x, 'Claire')).toMatchObject({ capacity: 7, updated_by: 'Lou' });
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  // Mutation MX13 de la relecture du second tour (non détectée) : un conflit constaté dans la transaction du rejeu reste un
  // refus même si le gestionnaire du point rattrape l'erreur et répond « réussi » — jamais une opération distribuée sans
  // effet au point. Même garde pour une saisie identique refusée sans conflit (C17). Le gestionnaire remplacé écrit en
  // outre une autre capacité après l'erreur rattrapée (seconde transaction de la même opération) : annulée de même.
  it('C20 : gestionnaire du point qui rattrape l’erreur du rejeu et écrit de nouveau — conflit et saisie identique restent refusés, rien d’appliqué ni distribué, trois espaces identiques', async () => {
    const s = await chain();
    const svc = () => s.p.requireSession().service('portfolio', (x) => new PortfolioService(x));
    s.p.registerHandlers(
      {
        'portfolio.setCapacity': (p: { resource: string; unit: string; period: 'week' | 'month'; capacity: number | null }) => {
          try {
            return svc().setCapacity(p.resource, p.unit, p.period, p.capacity);
          } catch {
            try {
              return svc().setCapacity(`${p.resource} (rattrapage)`, p.unit, p.period, p.capacity);
            } catch {
              return svc().capacities();
            }
          }
        },
      } as never,
      { override: true },
    );
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 11 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 12 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, received: 1, receivedFailed: 0 });
    expect(await s.b.call('sync.conflicts')).toEqual([expect.objectContaining({ kind: 'same-field', entityKind: 'portfolio_capacity', fields: [{ key: 'capacity', base: 6, mine: 12, theirs: 11 }] })]);
    identical(s.p, s.a, s.b);
    // Saisie identique concurrente (A : 11 → 4 → 11 ; B ressaisit 11) : refusée sans conflit malgré le gestionnaire.
    await s.b.call('sync.resolveConflict', { id: (await s.b.call('sync.conflicts'))[0]!.id, choice: 'acknowledge' });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 4 });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 11 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 11 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, received: 2, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 0 });
    identical(s.p, s.a, s.b);
    // Aucune opération de Lou appliquée (donc distribuée) par le point ; aucune écriture de rattrapage au point.
    expect(s.p.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_authority_log WHERE status = 'applied' AND json_extract(op, '$.accountName') = 'Lou'`)!.n).toBe(0);
    expect(s.p.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM portfolio_capacities WHERE resource LIKE '%(rattrapage)'`)!.n).toBe(0);
  });

  // Mutation MX6 de la relecture du second tour (vue par le seul essai unitaire de l'index) : les opérations du nœud de
  // l'envoi ne sont jamais concurrentes des siennes. Seul cas de bout en bout où une opération du même nœud est
  // appliquée au point après la base causale d'une écriture suivante : B envoie sa première saisie, mais son tirage
  // échoue (base non avancée) ; sa seconde saisie, sur la même capacité, part au cycle suivant. Les lignes écrites
  // pendant un même envoi ne sont jamais lues par l'index de cet envoi (constat : deux saisies d'un même envoi ne
  // distinguent pas la mutation).
  it('C21 : saisie de B envoyée, tirage en échec, nouvelle saisie de la même capacité — jamais concurrente de la sienne, appliquée, trois espaces identiques', async () => {
    const s = await chain();
    const pull = authority!.pull.bind(authority!);
    let broken = true;
    (authority as unknown as { pull: typeof pull }).pull = async (...args: Parameters<typeof pull>) => {
      if (broken) throw new Error('tirage en panne (essai)');
      return pull(...args);
    };
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: false, sent: 2, refused: 0, received: 0 });
    clock.at += 1000;
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 7 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
    broken = false;
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 4, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(pair(x, s.beta)).toEqual([7, 7]);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });
});

/** Version 1.1.0 de la méthode de pilotage (charge en `unit` par semaine), importée sur un espace. */
async function importV2(x: BackendApp, unit = 'h') {
  const v2 = structuredClone(pilotageSimpleMethod()) as unknown as { version: string; name: string; modules: { finance: { workload: { unit: string } } } };
  v2.version = '1.1.0';
  v2.modules.finance.workload.unit = unit;
  await x.call('methods.importDefinition', { definition: v2 as never });
}
/** Ligne complète de la capacité de Claire (projet), heure et auteur compris. */
const financeLine = (x: BackendApp, projectId: string) => x.requireSession().db.get<Record<string, unknown>>('SELECT capacity, unit, period, updated_at, updated_by FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, 'Claire') ?? null;
/** Ligne complète de la capacité partagée de Claire (j par semaine), heure et auteur compris. */
const sharedLine = (x: BackendApp) => x.requireSession().db.get<Record<string, unknown>>(`SELECT capacity, updated_at, updated_by FROM portfolio_capacities WHERE resource = 'Claire' AND unit = 'j' AND period = 'week'`) ?? null;
/** Tables répliquées qui diffèrent du point, hors `project_migrations` (numéro local `event_seq`, écart préexistant à T6). */
const contentDiff = (p: BackendApp, x: BackendApp) => differingTables(fingerprints(x), fingerprints(p)).filter((t) => t !== 'project_migrations');

describe('T6, quatrième tour — relecture du troisième tour (rejeu reçu figé par le point, saisies égales concurrentes)', () => {
  // Défaut MAJEUR de la relecture du troisième tour (sondes Z2, Z2b, Z2c : miroir de R7, côté poste). Rouge sur le code du
  // troisième tour : le poste qui avait migré Beta en « h » avant de recevoir la saisie de l'autre poste la rejouait après
  // sa migration et y relisait l'unité « h » — 5 h appliqués dans sa charge, 5 j ignorés au point et sur l'auteur,
  // historique de ce poste attribuant à l'auteur un changement d'unité jamais fait ; aucun conflit, aucune divergence,
  // écart durable après deux cycles.
  for (const order of ['receiver-a', 'receiver-b'] as const) {
    it(`C22 (${order === 'receiver-a' ? 'sonde Z2 : B saisit, A migre' : 'sonde Z2b : A saisit, B migre'}) : saisie reçue par un poste qui a migré la méthode du projet avant de la recevoir — rejouée telle que le point l’a appliquée (5 j), jamais réinterprétée ; trois espaces identiques, écart EC-26 visible partout`, async () => {
      const s = await chain();
      // Version « h » de la méthode connue partout ; le projet Beta reste en 1.0.0 (« j »).
      await importV2(s.a);
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
      expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
      clock.at += 1000;
      const [author, receiver] = order === 'receiver-a' ? [s.b, s.a] : [s.a, s.b];
      const authorName = order === 'receiver-a' ? 'Lou' : 'Camille';
      await author.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
      expect(await author.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
      clock.at += 1000;
      // Le poste qui reçoit, sans avoir tiré, migre Beta en 1.1.0 (« h »).
      const project = await receiver.call('projects.get', { id: s.beta });
      await receiver.call('projects.migrate', { id: s.beta, rev: project.project.rev, toVersion: '1.1.0' });
      // Deux cycles complets (sonde Z2c : l'écart durait).
      for (let i = 0; i < 2; i++) {
        expect(await receiver.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
        expect(await author.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
      }
      for (const x of [s.a, s.b]) expect(contentDiff(s.p, x)).toEqual([]);
      for (const x of [s.p, s.a, s.b]) {
        expect(capacityOf(x, s.beta, 'Claire')).toMatchObject({ capacity: 5, unit: 'j', period: 'week', updated_by: authorName });
        // Méthode en « h » partout : la saisie en « j » est ignorée dans la charge (EC-26), visible, jamais convertie.
        const w = await x.call('finance.workload', { projectId: s.beta });
        expect(w.unit).toBe('h');
        expect(w.ignoredCapacities).toEqual([{ resource: 'Claire', capacity: 5, unit: 'j', period: 'week' }]);
        expect(w.resources.find((r) => r.resource === 'Claire')?.capacity ?? null).toBeNull();
      }
      // Historique du poste qui a migré : la saisie de l'auteur telle qu'il l'a faite (5 j), jamais un changement d'unité.
      const last = receiver.requireSession().db.get<{ actor_name: string; changes: string; data: string }>(`SELECT actor_name, changes, data FROM events WHERE action = 'finance.capacity_set' ORDER BY seq DESC LIMIT 1`)!;
      expect(last.actor_name).toBe(authorName);
      expect(JSON.parse(last.changes)).toEqual([
        { field: 'capacity', before: 2, after: 5 },
        { field: 'unit', before: 'j', after: 'j' },
        { field: 'period', before: 'week', after: 'week' },
      ]);
      expect(JSON.parse(last.data)).toMatchObject({ summary: 'Capacité de Claire : 5 j par semaine (au lieu de 2 j par semaine)', unit: 'j', period: 'week' });
      expect(await s.a.call('sync.conflicts')).toEqual([]);
      expect(await s.b.call('sync.conflicts')).toEqual([]);
      expect((await receiver.call('sync.journal')).divergences ?? []).toEqual([]);
    });
  }

  // Contrat (ajout facultatif du quatrième tour) : unité et période d'une saisie directe sont celles de la méthode du
  // projet — une autre valeur est refusée (jamais une capacité enregistrée dans une autre unité que celle de la méthode,
  // jamais convertie) ; les mêmes valeurs : saisie ordinaire.
  it('C22c : saisie directe avec une unité ou une période autre que celles de la méthode — refusée, rien d’enregistré ni de capté', async () => {
    const s = await chain();
    await expect(s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5, unit: 'h' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5, unit: 'j', period: 'month' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(capacityOf(s.b, s.beta, 'Claire')).toMatchObject({ capacity: 2, unit: 'j', period: 'week' });
    expect(s.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE method = 'finance.setCapacity'`)!.n).toBe(0);
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5, unit: 'j', period: 'week' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(capacityOf(x, s.beta, 'Claire')).toMatchObject({ capacity: 5, unit: 'j', period: 'week', updated_by: 'Lou' });
  });

  // Sondes Z3 et Z3b de la relecture du troisième tour (rouges sur le code du troisième tour : la première saisie de B,
  // égale à la valeur du point, y était appliquée avec l'heure et l'auteur de B ; B rejouait ensuite la saisie de A et
  // prenait les siens ; après « Prendre acte », empreintes différentes sans divergence présentée).
  for (const second of [7, null] as const) {
    it(`C23 (${second === null ? 'sonde Z3b, retrait' : 'sonde Z3'}) : A pose 5 et synchronise ; B, sans tirer, pose 5 puis ${second === null ? 'retire' : '7'} — saisie égale concurrente refusée sans conflit, seconde en conflit ; trois espaces identiques, heure et auteur compris, avant et après « Prendre acte »`, async () => {
      const s = await chain();
      await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
      await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
      clock.at += 1000;
      await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
      await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
      clock.at += 1000;
      await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: second });
      await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: second });
      clock.at += 1000;
      expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 4, received: 2, receivedFailed: 0 });
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 0 });
      identical(s.p, s.a, s.b);
      for (const x of [s.p, s.a, s.b]) {
        expect(capacityOf(x, s.beta, 'Claire')).toMatchObject({ capacity: 5, updated_by: 'Camille' });
        expect(sharedOf(x, 'Claire')).toMatchObject({ capacity: 5, updated_by: 'Camille' });
      }
      expect(financeLine(s.b, s.beta)).toEqual(financeLine(s.p, s.beta));
      expect(sharedLine(s.b)).toEqual(sharedLine(s.p));
      // Premières saisies (égales à la valeur du point) : refus sans conflit ; secondes : conflit à arbitrer.
      const refused = (await s.b.call('sync.journal')).entries.filter((e) => e.state === 'refused');
      expect(refused.filter((e) => e.error?.message.startsWith('Même valeur déjà au point')).length).toBe(2);
      const conflicts = await s.b.call('sync.conflicts');
      expect(conflicts.map((c) => [c.kind, c.entityKind, c.fields[0]]).sort()).toEqual([
        ['same-field', 'finance_capacity', { key: 'capacity', base: 5, mine: second, theirs: 5 }],
        ['same-field', 'portfolio_capacity', { key: 'capacity', base: 5, mine: second, theirs: 5 }],
      ]);
      for (const c of conflicts) await s.b.call('sync.resolveConflict', { id: c.id, choice: 'acknowledge' });
      expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0 });
      identical(s.p, s.a, s.b);
      expect((await s.b.call('sync.journal')).divergences ?? []).toEqual([]);
    });
  }

  // Sonde Z4 de la relecture du troisième tour (rouge sur le code du troisième tour) : le refus disait « saisie de
  // nouveau, valeur inchangée » et « votre nouvelle saisie identique » — résumé de la déclaration faite **au point** ;
  // pour B, la saisie changeait la valeur (2 → 7, inscrite à son historique).
  it('C24 (sonde Z4) : A pose 3 puis 7 ; B, sans tirer, pose 7 (2 → 7 chez lui) — refus sans conflit au message exact pour l’auteur, trois espaces identiques', async () => {
    const s = await chain();
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    clock.at += 1000;
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 7 });
    clock.at += 1000;
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 7 });
    clock.at += 1000;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, received: 2, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    const [refused] = (await s.b.call('sync.journal')).entries.filter((e) => e.state === 'refused');
    const message = refused!.error!.message;
    expect(message).toContain('Même valeur déjà au point');
    expect(message).toContain('Capacité de Claire : 7 j par semaine');
    expect(message).not.toMatch(/identique|inchangée|de nouveau/);
    expect(message).toContain('aucun arbitrage n’est nécessaire');
  });

  // Mutation M13 de la relecture du troisième tour (non détectée) : les déclarations d'écritures sans événement sont
  // effacées à la fin du crochet de capture de chaque transaction — sur le poste qui écrit comme au point qui rejoue,
  // transaction validée ou annulée (refus sans conflit). Jamais une liste qui grandit pendant toute la session.
  it('C25 (mutation M13) : déclarations des saisies égales effacées après chaque transaction, sur le poste et au point', async () => {
    const s = await chain();
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 5 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    // B, sans tirer : valeurs présentes chez lui saisies de nouveau, deux écritures sans événement sur ce poste. Au point,
    // la capacité du projet (écrite par A entre-temps) y change la valeur : conflit ; la partagée y est égale, sans
    // écriture concurrente : appliquée, déclarée au point dans la transaction du rejeu.
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 2 });
    await s.b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 6 });
    const ops = s.b.requireSession().db.all<{ id: string }>(`SELECT id FROM sync_ops WHERE method LIKE '%.setCapacity' ORDER BY local_seq`).map((r) => r.id);
    expect(ops.length).toBe(2);
    for (const id of ops) expect(unrecordedWritesOf(s.b.requireSession(), id)).toEqual([]);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 1, received: 1 });
    for (const id of ops) expect(unrecordedWritesOf(s.p.requireSession(), id)).toEqual([]);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
  });

  // Audit de la règle « contexte figé par le point » : seules les valeurs relues dans le contexte (clés des changements
  // du point qui ne sont pas des paramètres) **et déclarées en paramètre par le contrat de la méthode** sont ajoutées à
  // l'opération distribuée. Sur les écritures captées de l'essai (projets renommés, point d'ordre du jour, rôle et
  // attribution, rôle de projet, jalon, capacités : saisie, saisie égale, retrait), seule `finance.setCapacity` est figée.
  it('C26 (audit) : opérations distribuées par le point — seules les capacités d’un projet y portent leur unité et leur période, paramètres d’origine inchangés', async () => {
    const s = await chain({ audit: true });
    for (const id of [s.alpha, s.gamma]) {
      const pj = await s.b.call('projects.get', { id });
      await s.b.call('projects.update', { id, rev: pj.project.rev, name: `${pj.project.name} (renommé)` });
    }
    await s.b.call('meetings.updateAgendaPoint', { id: s.agendaPoint, notes: 'Notes de Lou' });
    await s.b.call('finance.setCapacity', { projectId: s.alpha, resource: 'Claire', capacity: 4 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const read = (await s.a.call('access.roles')).find((r) => r.name === 'Lecture')!;
    await s.a.call('access.updateRole', { id: read.id, rev: read.rev, permissions: [...read.permissions, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: s.alpha } }] as never });
    await s.a.call('access.unassign', { id: (await s.a.call('access.assignments')).find((x) => x.accountId === s.bob.id)!.id });
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Camille' });
    await s.a.call('phases.plan', { projectId: s.gamma, phaseKey: 'cadrage', plannedEnd: '2026-11-02' });
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    clock.at += 1000;
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    clock.at += 1000;
    await s.a.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: null });
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 4 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    const sent = new Map<string, Record<string, unknown>>();
    for (const x of [s.a, s.b]) for (const r of x.requireSession().db.all<{ id: string; params: string | null }>('SELECT id, params FROM sync_ops')) sent.set(r.id, (JSON.parse(r.params ?? 'null') ?? {}) as Record<string, unknown>);
    const pinned: [string, string[]][] = [];
    for (const r of s.p.requireSession().db.all<{ op: string }>(`SELECT op FROM sync_authority_log WHERE status = 'applied' ORDER BY seq`)) {
      const op = JSON.parse(r.op) as { id: string; method: string; params: Record<string, unknown> | null };
      const original = sent.get(op.id);
      if (op.method.startsWith('items.') || !original) continue;
      const added = Object.keys(op.params ?? {}).filter((k) => !Object.prototype.hasOwnProperty.call(original, k));
      if (added.length) pinned.push([op.method, added.sort()]);
      for (const k of Object.keys(original)) expect(op.params?.[k]).toEqual(original[k]);
    }
    expect(pinned).toEqual([
      ['finance.setCapacity', ['period', 'unit']],
      ['finance.setCapacity', ['period', 'unit']],
      ['finance.setCapacity', ['period', 'unit']],
      ['finance.setCapacity', ['period', 'unit']],
    ]);
    for (const x of [s.a, s.b]) expect(contentDiff(s.p, x)).toEqual([]);
    for (const x of [s.p, s.a, s.b]) expect(capacityOf(x, s.beta, 'Claire')).toBeUndefined();
  });
});
