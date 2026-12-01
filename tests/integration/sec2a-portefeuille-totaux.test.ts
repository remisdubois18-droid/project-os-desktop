/**
 * Chantier SEC, tranche SEC-2a — `portfolio.overview` et `portfolio.workload` d'un compte qui ne voit pas tout : chaque
 * agrégat est calculé sur les **seuls projets vus** et les **seuls objets lus** (REV-PI-2, `docs/DECISIONS.md` : « le
 * portefeuille suit la grille, totaux cohérents avec ce que le compte voit » ; la grille et le modèle Direction viendront
 * plus tard). Sonde : `docs/chantiers/SEC/sondes-2026-10-23/sonde-2a.md` (constats T1, N, T2, T4b, X).
 *
 * Sans la grille, les décisions d'aujourd'hui font foi :
 * - objet **lu** : `items.get` accordé (décideur à blanc `portfolio/reads.ts` ; décision qui échoue = non lu) ;
 * - projet **vu** : présent dans `projects.list` du même compte (liste refusée = aucun projet vu) — essai
 *   d'équivalence sur une série de comptes (« ÉQUIVALENCE ») ;
 * - projet vu sans « Lire un projet » : ligne alignée sur le résumé projeté de `projects.list` (code, phase, dernière
 *   activité retirés).
 * Totaux : règle du module appliquée aux lignes rendues (`computeTotals(rows)`), projets exclus par le filtre comptés
 * parmi les projets vus, conflits de dépendance comptés seulement si l'objet aval est lu.
 *
 * Non-régressions (`toEqual`) : mode individuel, propriétaire et lecteur de tout l'espace reçoivent la synthèse et la
 * charge partagée d'avant ; la synthèse gardée (EC-19) n'est jamais servie d'un compte à l'autre.
 */
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PORTFOLIO_READ, readDecider } from '../../src/backend/modules/portfolio/reads';
import { PortfolioService } from '../../src/backend/modules/portfolio/service';
import type { ServiceWriteInput } from '../../src/backend/modules/types';
import type { AccessPermission, AccessScope } from '../../src/core/contracts/api/access';
import type { PortfolioOverview } from '../../src/core/contracts/api/portfolio';
import { computeTotals } from '../../src/core/portfolio';
import { buildPortfolioBench, BENCH_TODAY } from '../../scripts/bench/portfolio-data';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };
/** Règle à valeur fixe (même forme qu'@moi, sans dépendre du nom du compte). */
const MARC: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: 'Marc' };
const group = (g: string, scope: AccessScope = WS): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope });
const listProjects: AccessPermission = { grant: { kind: 'capability', method: 'projects.list' }, scope: WS };
const readType = (typeKey: string, projectId?: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey, ...(projectId ? { projectId } : {}) } });
const readProject = (projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'project', projectId } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
const today = '2026-10-20';

/**
 * Espace d'équipe, méthode simple avec risques, budget et charge d'exemple :
 * - Travaux (code « TRV ») : A-1 en retard (charge 2, Marc), A-2 terminée, D-1 « Décision SECRET-T » à instruire,
 *   R-1 risque « SECRET-R », L-1 ligne budgétaire « SECRET-L » ; A-1 et D-1 dépendent de l'action de Voirie ;
 * - Voirie : « Action SECRET-V », en retard et bloquée (responsable Marc, charge 3) ;
 * - Clos : une action, projet clôturé.
 */
async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const methodKey = 'exemple.simple_pilotage';
  const travaux = await app.call('projects.create', { name: 'Travaux', methodKey, code: 'TRV' });
  const voirie = await app.call('projects.create', { name: 'Voirie', methodKey });
  const clos = await app.call('projects.create', { name: 'Clos', methodKey });
  const a1 = await app.call('items.create', {
    projectId: travaux.id,
    typeKey: 'action',
    title: 'Action en retard',
    fields: { debut: '2026-09-28', echeance: '2026-10-01', responsable: 'Marc', charge: 2 },
  });
  const a2 = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Action faite' });
  await app.call('items.transition', { id: a2.id, rev: a2.rev, to: 'terminee' });
  const d1 = await app.call('items.create', { projectId: travaux.id, typeKey: 'decision', title: 'Décision SECRET-T' });
  await app.call('items.create', { projectId: travaux.id, typeKey: 'risque', title: 'Risque SECRET-R', fields: { probabilite: 'probable', impact: 'fort' } });
  await app.call('items.create', { projectId: travaux.id, typeKey: 'ligne_budgetaire', title: 'Ligne SECRET-L', fields: { montant_prevu: 1000, montant_engage: 1200 } });
  const v1 = await app.call('items.create', {
    projectId: voirie.id,
    typeKey: 'action',
    title: 'Action SECRET-V',
    fields: { debut: '2026-09-28', echeance: '2026-10-02', responsable: 'Marc', charge: 3 },
  });
  await app.call('items.transition', { id: v1.id, rev: v1.rev, to: 'bloquee' });
  await app.call('links.create', { projectId: travaux.id, fromId: a1.id, toId: v1.id, kind: 'depends_on' });
  await app.call('links.create', { projectId: travaux.id, fromId: d1.id, toId: v1.id, kind: 'depends_on' });
  await app.call('items.create', { projectId: clos.id, typeKey: 'action', title: 'Bilan' });
  const closRev = (await app.call('projects.get', { id: clos.id })).project.rev;
  await app.call('projects.close', { id: clos.id, rev: closRev, kind: 'approved', comment: 'Clôture pour l’essai.' });
  const individual = {
    overview: await app.call('portfolio.overview', { today }),
    all: await app.call('portfolio.overview', { today, includeClosed: true }),
    workload: await app.call('portfolio.workload', { period: 'week' }),
    workloadAll: await app.call('portfolio.workload', { period: 'week', includeClosed: true }),
  };
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, owner, travaux, voirie, clos, a1, a2, d1, v1, individual };
}

/** Compte créé par le propriétaire, rôle attribué sur la portée donnée, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

/** Projets de la liste des projets du compte (refus = aucun), par nom. */
const seenNames = async (app: BackendApp) => (await app.call('projects.list').catch(() => [])).map((p) => p.name).sort();
const total = (ov: PortfolioOverview, key: string) => ov.totals.find((t) => t.key === key)!.value;

describe('SEC-2a — portefeuille de qui ne voit pas tout : totaux et agrégats', () => {
  it('Tia (lit les actions de Travaux) : une ligne, compteurs, avancement, risques, budget, conflits et totaux sur ses seuls objets lus', async () => {
    const w = await world();
    await member(w.app, w.owner.id, 'Tia', [group('portfolio'), readType('action', w.travaux.id)]);
    expect(await seenNames(w.app)).toEqual(['Travaux']);
    const ov = await w.app.call('portfolio.overview', { today });
    expect(JSON.stringify(ov)).not.toMatch(/SECRET|Voirie/);
    expect(ov.rows.map((r) => r.name)).toEqual(['Travaux']);
    const row = ov.rows[0]!;
    expect.soft(row.progress.applicable && { done: row.progress.value.done, counted: row.progress.value.counted }).toEqual({ done: 1, counted: 2 });
    expect.soft(row.overdue.applicable && row.overdue.value.map((x) => x.id)).toEqual([w.a1.id]);
    expect.soft(row.blocked.applicable && row.blocked.value).toEqual([]);
    expect.soft(row.pendingDecisions.applicable && row.pendingDecisions.value).toEqual([]);
    expect.soft(row.risks.applicable && { open: row.risks.value.open, unrated: row.risks.value.unrated, highest: row.risks.value.highest }).toEqual({ open: 0, unrated: 0, highest: null });
    expect.soft(row.budget.applicable && { planned: row.budget.value.planned, committed: row.budget.value.committed, overrun: row.budget.value.overrun }).toEqual({
      planned: 0,
      committed: 0,
      overrun: false,
    });
    // A-1 → Voirie en conflit (A-1 lue) ; D-1 → Voirie aussi, mais D-1 n'est pas lue.
    expect.soft(row.dependencyConflicts).toBe(1);
    // Résumé projeté de `projects.list` (Tia ne lit pas la fiche) : ni code, ni dernière activité.
    expect.soft({ code: row.code, lastActivity: row.lastActivity }).toEqual({ code: null, lastActivity: null });
    expect.soft({
      projects: total(ov, 'projects'),
      overdue: total(ov, 'overdue'),
      blocked: total(ov, 'blocked'),
      pendingDecisions: total(ov, 'pendingDecisions'),
      progress: total(ov, 'progress'),
      dependencyConflicts: total(ov, 'dependencyConflicts'),
    }).toEqual({ projects: '1', overdue: '1', blocked: '0', pendingDecisions: '0', progress: '50 %', dependencyConflicts: '1' });
    expect.soft(ov.totals).toEqual(computeTotals(ov.rows));
    // « Clos » n'est pas vu : il n'est pas compté parmi les projets écartés par le filtre.
    expect.soft(ov.excluded).toEqual({ count: 0, statuses: [] });
    const all = await w.app.call('portfolio.overview', { today, includeClosed: true });
    expect.soft(all.rows.map((r) => r.name)).toEqual(['Travaux']);
    expect.soft(all.totals).toEqual(computeTotals(all.rows));
  }, 60_000);

  it('propriétaire : mêmes compteurs que le mode individuel (témoin des valeurs ci-dessus)', async () => {
    const w = await world();
    const ov = await w.app.call('portfolio.overview', { today });
    const row = ov.rows.find((r) => r.projectId === w.travaux.id)!;
    expect(row.progress.applicable && { done: row.progress.value.done, counted: row.progress.value.counted }).toEqual({ done: 1, counted: 3 });
    expect(row.dependencyConflicts).toBe(2);
    expect(row.code).toBe('TRV');
    expect(row.risks.applicable && row.risks.value.open).toBe(1);
    expect(row.budget.applicable && row.budget.value.planned).toBe(1000);
    expect(ov.excluded.count).toBe(1);
  }, 60_000);

  it('Pia (« Lire le portefeuille » seul, liste des projets refusée) : aucune ligne, totaux à zéro, rien d’écarté, charge partagée vide', async () => {
    const w = await world();
    await member(w.app, w.owner.id, 'Pia', [group('portfolio')]);
    expect(await seenNames(w.app)).toEqual([]);
    const ov = await w.app.call('portfolio.overview', { today });
    expect(ov.rows).toEqual([]);
    expect(ov.totals).toEqual(computeTotals([]));
    expect(ov.excluded).toEqual({ count: 0, statuses: [] });
    const load = await w.app.call('portfolio.workload', { period: 'week', includeClosed: true });
    expect(load.projects).toEqual([]);
    expect(JSON.stringify(load)).not.toMatch(/SECRET|Voirie|Travaux|"Clos"/);
  }, 60_000);

  it('couche du module seule (sans le filtre d’accès) : synthèse et charge partagée déjà réduites aux objets lus (relecture, N5)', async () => {
    const w = await world();
    // Action chargée de Zoé dans Travaux : illisible pour Marco (règle « responsable Marc »), qui voit Travaux et Voirie.
    const z = await w.app.call('items.create', {
      projectId: w.travaux.id,
      typeKey: 'action',
      title: 'Action SECRET-Z',
      fields: { debut: '2026-09-28', echeance: '2026-10-02', responsable: 'Zoé', charge: 4 },
    });
    await member(w.app, w.owner.id, 'Marco', [group('portfolio'), listProjects, { ...readType('action'), rule: MARC }]);
    expect(await seenNames(w.app)).toEqual(['Travaux', 'Voirie']);
    const api = { overview: await w.app.call('portfolio.overview', { today }), workload: await w.app.call('portfolio.workload', { period: 'week', includeClosed: true }) };
    // Service du module appelé directement pour le compte choisi (aucun `filterResult`) : chaque couche est éprouvée
    // seule — le filtre d'accès l'est par les témoins M13 et X3 (`acces-fuites-*`).
    const s = w.app.requireSession();
    expect(s.actor.name).toBe('Marco');
    const guests = w.app.modules.find((m) => m.meetingGuests)?.meetingGuests ?? null;
    const svc = new PortfolioService(s, guests);
    const module = { overview: svc.overview(today, false), workload: svc.workload('week', true) };
    expect(JSON.stringify(module)).not.toMatch(/SECRET-Z|Zoé|"Clos"/);
    expect(JSON.stringify(module)).not.toContain(z.id);
    const cited = module.workload.groups.flatMap((g) => [...g.resources.flatMap((r) => r.cells.flatMap((c) => c.contributions)), ...g.unscheduled]).map((c) => c.itemId);
    expect(new Set(cited)).toEqual(new Set([w.a1.id, w.v1.id]));
    // Intégration de l'étape 2 d'EQUIPE-DROITS (2-D8 ; ancienne attente : égalité stricte du module et de l'API) : seul le filtre
    // d'accès sait qu'un projet est lu en partie ; il pose `partialRead` et vide les alertes sur le budget de chaque projet que Marco
    // ne lit pas en entier (ici Travaux seul, où l'action SECRET-Z lui échappe). Le reste est égal au module.
    const partial = (id: string) => id === w.travaux.id;
    const filtered = {
      ...module,
      overview: {
        ...module.overview,
        rows: module.overview.rows.map((r) => (r.budget.applicable && partial(r.projectId) ? { ...r, budget: { ...r.budget, value: { ...r.budget.value, alerts: [], partialRead: true as const } } } : r)),
      },
    };
    expect(api.overview.rows.filter((r) => r.budget.applicable && r.budget.value.partialRead).map((r) => r.projectId)).toEqual([w.travaux.id]);
    expect(filtered).toEqual(api);
  }, 60_000);

  it('portfolio.workload (Tia) : seuls les projets vus, charge des seuls objets lus', async () => {
    const w = await world();
    await member(w.app, w.owner.id, 'Tia', [group('portfolio'), readType('action', w.travaux.id)]);
    const load = await w.app.call('portfolio.workload', { period: 'week', includeClosed: true });
    expect(JSON.stringify(load)).not.toMatch(/SECRET|Voirie|"Clos"/);
    expect(load.projects.map((p) => p.projectName)).toEqual(['Travaux']);
    const cited = load.groups.flatMap((g) => [...g.resources.flatMap((r) => r.cells.flatMap((c) => c.contributions)), ...g.unscheduled]).map((c) => c.itemId);
    expect(cited.length).toBeGreaterThan(0);
    expect(new Set(cited)).toEqual(new Set([w.a1.id]));
  }, 60_000);

  it('ÉQUIVALENCE — projet vu = projet de `projects.list`, pour chaque forme de droits (lignes, charge partagée, projets écartés)', async () => {
    const w = await world();
    const configs: [string, AccessPermission[], ({ kind: 'project'; projectId: string } | undefined)?][] = [
      ['Pia — portefeuille seul', [group('portfolio')]],
      ['Tia — type « action » de Travaux', [group('portfolio'), readType('action', w.travaux.id)]],
      ['Lecteur de Travaux (portée projet)', [group('portfolio'), readProject(w.travaux.id)]],
      ['Règle sur tout l’espace (responsable Marc)', [group('portfolio'), listProjects, { grant: READ, scope: WS, rule: MARC }]],
      ['Règle sur le type « action » de tout projet (responsable Marc)', [group('portfolio'), listProjects, { ...readType('action'), rule: MARC }]],
      ['Objet seul (action de Voirie)', [group('portfolio'), readObject(w.v1.id)]],
      ['Objets de tout l’espace sans « Lire un projet »', [group('portfolio'), listProjects, group('items')]],
      ['Objets d’un type par le groupe « Objets » (liste des projets refusée)', [group('portfolio'), group('items', { kind: 'type', typeKey: 'action', projectId: w.travaux.id })]],
      ['Type « action » du projet clos', [group('portfolio'), readType('action', w.clos.id)]],
      ['Lecteur de tout l’espace', [{ grant: READ, scope: WS }]],
      ['Responsable attribué sur Travaux + portefeuille sur l’espace', [group('portfolio'), { grant: READ, scope: WS }], { kind: 'project', projectId: w.travaux.id }],
    ];
    const s = w.app.requireSession();
    const statusOf = new Map(s.projects.list().map((p) => [p.name, p.status]));
    const mismatches: string[] = [];
    // Relecture M-2 : un appel refusé n'est pas compté « égal » — les refus sont listés à part.
    const refused: string[] = [];
    let i = 0;
    for (const [label, permissions, scope] of configs) {
      await member(w.app, w.owner.id, `Compte ${++i}`, permissions, scope ?? WS);
      const seen = await seenNames(w.app);
      const all = await w.app.call('portfolio.overview', { today, includeClosed: true }).catch(() => null);
      const active = await w.app.call('portfolio.overview', { today }).catch(() => null);
      const load = await w.app.call('portfolio.workload', { period: 'week', includeClosed: true }).catch(() => null);
      if (!all || !active || !load) {
        refused.push(label);
        continue;
      }
      const got = {
        rows: all.rows.map((r) => r.name).sort(),
        workload: load.projects.map((p) => p.projectName).sort(),
        excluded: active.excluded.count,
        totals: JSON.stringify(all.totals) === JSON.stringify(computeTotals(all.rows)),
      };
      const want = { rows: seen, workload: seen, excluded: seen.filter((n) => statusOf.get(n) !== 'active').length, totals: true };
      if (JSON.stringify(got) !== JSON.stringify(want)) mismatches.push(`${label} : liste ${JSON.stringify(want)} ≠ portefeuille ${JSON.stringify(got)}`);
    }
    expect(mismatches).toEqual([]);
    // Seul refus : le cas Léa (D-SEC-3, `catalog.ts`, hors de cette tranche) — portefeuille attribué sur un projet.
    expect(refused).toEqual(['Responsable attribué sur Travaux + portefeuille sur l’espace']);
  }, 120_000);

  it('non-régression : mode individuel = propriétaire en équipe = lecteur de tout (synthèse et charge partagée, `toEqual`)', async () => {
    const w = await world();
    const now = async () => ({
      overview: await w.app.call('portfolio.overview', { today }),
      all: await w.app.call('portfolio.overview', { today, includeClosed: true }),
      workload: await w.app.call('portfolio.workload', { period: 'week' }),
      workloadAll: await w.app.call('portfolio.workload', { period: 'week', includeClosed: true }),
    });
    expect(await now()).toEqual(w.individual);
    await member(w.app, w.owner.id, 'Lecteur', [{ grant: READ, scope: WS }]);
    expect(await now()).toEqual(w.individual);
  }, 60_000);

  it('synthèse gardée par compte : propriétaire, puis Tia, puis propriétaire, sans écriture entre les appels', async () => {
    const w = await world();
    const tia = await member(w.app, w.owner.id, 'Tia', [group('portfolio'), readType('action', w.travaux.id)]);
    // Le choix d'un compte écrit dans la base ; un changement de profil du poste, non (même technique que `sec-portfolio-activite`).
    const p1 = w.app.profile();
    const p2 = { id: `${p1.id}-2`, name: 'Second profil' };
    const useProfile = (p: { id: string; name: string }) => w.app.settings.update((st) => void (st.profile = p));
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    useProfile(p2);
    await w.app.call('access.selectAccount', { accountId: tia.id });
    const stamp = () => w.app.requireSession().db.get<{ n: number }>('SELECT total_changes() AS n')!.n;
    const before = stamp();
    const names = async (p: { id: string; name: string }) => {
      useProfile(p);
      const ov = await w.app.call('portfolio.overview', { today });
      return [ov.rows.map((r) => r.name), total(ov, 'overdue')];
    };
    expect(await names(p1)).toEqual([['Travaux', 'Voirie'], '2']);
    expect(await names(p2)).toEqual([['Travaux'], '1']);
    expect(await names(p1)).toEqual([['Travaux', 'Voirie'], '2']);
    expect(await names(p2)).toEqual([['Travaux'], '1']);
    expect(stamp()).toBe(before);
    useProfile(p1);
  }, 60_000);

  it('décision qui échoue = objet non lu : la synthèse est rendue, sans l’objet ni message (Marc, règle @moi)', async () => {
    const w = await world();
    await member(w.app, w.owner.id, 'Marc', [group('portfolio'), listProjects, { ...readType('action'), rule: MINE }]);
    expect(await seenNames(w.app)).toEqual(['Travaux', 'Voirie']);
    const s = w.app.requireSession();
    const original = s.checkServiceWrite.bind(s);
    // Décision qui lève sur A-1 (comme une copie reçue illisible : `INTERNAL` portant l'identifiant de l'objet).
    s.checkServiceWrite = (input: ServiceWriteInput) => {
      if (input.target.objectId === w.a1.id || input.target.subject?.title === 'Action en retard') throw new Error(`copie illisible ${w.a1.id}`);
      return original(input);
    };
    try {
      const ov = await w.app.call('portfolio.overview', { today, includeClosed: true });
      expect(JSON.stringify(ov)).not.toContain(w.a1.id);
      // Travaux n'a plus d'objet lu (A-1 non lue) : il n'est plus vu ; Voirie reste, avec son action.
      expect(ov.rows.map((r) => r.name)).toEqual(['Voirie']);
      expect(ov.totals).toEqual(computeTotals(ov.rows));
      const load = await w.app.call('portfolio.workload', { period: 'week', includeClosed: true });
      expect(load.projects.map((p) => p.projectName)).toEqual(['Voirie']);
    } finally {
      s.checkServiceWrite = original;
    }
  }, 60_000);
});

/**
 * Reprise après relecture (AC-1, AC-3) : matrice des 13 formes de droits de la relecture — **projet du portefeuille ⊆
 * projet de `projects.list`**, jamais plus (une lecture tenue d'une invitation, `items.list` seule sur un objet ne
 * rendent pas un projet visible) ; méthode à phases lue sans la fiche (ni phase, ni jalon de phase).
 *
 * Espace : Travaux (A-1 « Action en retard » de Marc, D-1 « Décision SECRET-T », une décision supprimée), Voirie
 * (« Action SECRET-V » de Marc), Comité (méthode simple intégrée : « Action SECRET-C » de Zoé, réunion « Réunion
 * SECRET-M »), Phasé (méthode à phases, une action de Marc).
 */
async function worldWithMeeting() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  const methodKey = 'exemple.simple_pilotage';
  const travaux = await app.call('projects.create', { name: 'Travaux', methodKey, code: 'TRV' });
  const voirie = await app.call('projects.create', { name: 'Voirie', methodKey });
  const comite = await app.call('projects.create', { name: 'Comité', methodKey: 'builtin.simple' });
  const phase = await app.call('projects.create', { name: 'Phasé', methodKey: 'exemple.phases_pilotage', code: 'PHZ' });
  const a1 = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Action en retard', fields: { debut: '2026-09-28', echeance: '2026-10-01', responsable: 'Marc', charge: 2 } });
  const d1 = await app.call('items.create', { projectId: travaux.id, typeKey: 'decision', title: 'Décision SECRET-T' });
  const gone = await app.call('items.create', { projectId: travaux.id, typeKey: 'decision', title: 'Décision supprimée' });
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  const v1 = await app.call('items.create', { projectId: voirie.id, typeKey: 'action', title: 'Action SECRET-V', fields: { debut: '2026-09-28', echeance: '2026-10-02', responsable: 'Marc', charge: 3 } });
  await app.call('links.create', { projectId: travaux.id, fromId: a1.id, toId: v1.id, kind: 'depends_on' });
  await app.call('links.create', { projectId: travaux.id, fromId: d1.id, toId: v1.id, kind: 'depends_on' });
  const c1 = await app.call('items.create', { projectId: comite.id, typeKey: 'action', title: 'Action SECRET-C', fields: { responsable: 'Zoé' } });
  const { meeting } = await app.call('meetings.schedule', { projectId: comite.id, title: 'Réunion SECRET-M', date: '2026-10-10' });
  await app.call('items.create', { projectId: phase.id, typeKey: 'action', title: 'Action phasée', fields: { responsable: 'Marc' } });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, owner, travaux, voirie, comite, phase, a1, d1, gone, v1, c1, meeting };
}

const capability = (method: string, scope: AccessScope = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });

describe('SEC-2a reprise — projet du portefeuille ⊆ projet de `projects.list` (AC-1) ; essais N3, N4 (AC-3)', () => {
  it('MATRICE — 13 formes de droits de la relecture : portefeuille ⊆ liste des projets, refus listés à part, aucun texte d’un objet non lu', async () => {
    const w = await worldWithMeeting();
    const configs: [string, AccessPermission[], { scope?: { kind: 'project'; projectId: string }; invite?: boolean }?][] = [
      ['G1 invité seul', [group('portfolio'), listProjects], { invite: true }],
      ['G2 invité + items.list sur la réunion (objet)', [group('portfolio'), listProjects, capability('items.list', { kind: 'object', objectId: w.meeting.id })], { invite: true }],
      ['G3 invité + type action de Comité', [group('portfolio'), listProjects, readType('action', w.comite.id)], { invite: true }],
      ['G4 items.list seul sur A-1, sans items.get', [group('portfolio'), listProjects, capability('items.list', { kind: 'object', objectId: w.a1.id })]],
      ['R1 portée projet à règle (Marc) sur Travaux', [group('portfolio'), listProjects, { grant: READ, scope: { kind: 'project', projectId: w.travaux.id }, rule: MARC }]],
      ['R2 objet supprimé seul', [group('portfolio'), listProjects, readObject(w.gone.id)]],
      ['R3 items.get seul sur A-1 (objet)', [group('portfolio'), listProjects, capability('items.get', { kind: 'object', objectId: w.a1.id })]],
      ['R4 type action attribué sur Travaux', [readType('action'), listProjects, group('portfolio')], { scope: { kind: 'project', projectId: w.travaux.id } }],
      ['R5 fiche seule de Travaux, sans liste', [group('portfolio'), capability('projects.get', { kind: 'project', projectId: w.travaux.id })]],
      ['R6 historique seul', [group('portfolio'), listProjects, group('history')]],
      ['R7 type action de tout projet à règle Marc', [group('portfolio'), listProjects, { ...readType('action'), rule: MARC }]],
      ['R8 risks.register sur le type risque de Travaux + objets à règle Marc sur l’espace', [group('portfolio'), listProjects, capability('risks.register', { kind: 'type', typeKey: 'risque', projectId: w.travaux.id }), { grant: READ, scope: WS, rule: MARC }]],
      ['R9 type action de Phasé', [group('portfolio'), listProjects, readType('action', w.phase.id)]],
    ];
    const secrets = [w.d1, w.v1, w.c1, w.meeting].map((x) => ({ id: x.id, title: x.title }));
    const table: string[] = [];
    const more: string[] = [];
    const less: string[] = [];
    const refused: string[] = [];
    const unreadTexts: string[] = [];
    let i = 0;
    for (const [label, permissions, opts] of configs) {
      await w.app.call('access.selectAccount', { accountId: w.owner.id });
      const acc = await w.app.call('access.createAccount', { name: `Compte ${++i}` });
      const role = await w.app.call('access.createRole', { name: `Rôle ${i}`, permissions });
      await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: opts?.scope ?? WS });
      if (opts?.invite) await w.app.call('meetings.addParticipant', { meetingId: w.meeting.id, accountId: acc.id });
      await w.app.call('access.selectAccount', { accountId: acc.id });
      const list = await seenNames(w.app);
      const ov = await w.app.call('portfolio.overview', { today, includeClosed: true }).catch(() => null);
      const load = await w.app.call('portfolio.workload', { period: 'week', includeClosed: true }).catch(() => null);
      if (!ov || !load) {
        refused.push(label);
        continue;
      }
      const rows = ov.rows.map((r) => r.name).sort();
      const shared = load.projects.map((p) => p.projectName).sort();
      table.push(`${label} | ${JSON.stringify(list)} | ${JSON.stringify(rows)} | ${JSON.stringify(shared)}`);
      for (const n of [...rows, ...shared]) if (!list.includes(n)) more.push(`${label} : ${n}`);
      if (JSON.stringify(rows) !== JSON.stringify(list)) less.push(label);
      expect.soft(ov.totals, label).toEqual(computeTotals(ov.rows));
      // Nom d'un projet hors de la liste (N3), titre ou identifiant d'un objet que le compte ne lit pas : jamais rendus.
      const text = JSON.stringify([ov, load]);
      for (const name of ['Travaux', 'Voirie', 'Comité', 'Phasé']) if (!list.includes(name) && text.includes(name)) unreadTexts.push(`${label} : ${name}`);
      for (const x of secrets) {
        const read = await w.app.call('items.get', { id: x.id }).then(
          () => true,
          () => false,
        );
        if (!read && (text.includes(x.title) || text.includes(x.id))) unreadTexts.push(`${label} : ${x.title}`);
      }
    }
    console.log(['\nMATRICE (compte | projects.list | overview | workload)', ...table].join('\n'));
    expect(more).toEqual([]);
    expect(unreadTexts).toEqual([]);
    // Refus : le cas Léa (D-SEC-3, `catalog.ts`). « Moins vu » restant, écrit (`seenItems`) : R8 (lecture étroite d'une
    // autre capacité qu'`items.get`, avec une lecture à règle de tout l'espace).
    expect(refused).toEqual(['R4 type action attribué sur Travaux']);
    expect(less).toEqual(['R8 risks.register sur le type risque de Travaux + objets à règle Marc sur l’espace']);
  }, 240_000);

  it('G2 (relecture AC-1) : invité à la réunion, `items.list` sur elle — Comité absent de la liste, du portefeuille et de la charge partagée', async () => {
    const w = await worldWithMeeting();
    const acc = await w.app.call('access.createAccount', { name: 'Gina' });
    const role = await w.app.call('access.createRole', { name: 'Rôle de Gina', permissions: [group('portfolio'), listProjects, capability('items.list', { kind: 'object', objectId: w.meeting.id })] });
    await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await w.app.call('meetings.addParticipant', { meetingId: w.meeting.id, accountId: acc.id });
    await w.app.call('access.selectAccount', { accountId: acc.id });
    // Témoin : la réunion est lue (invitation), la fiche de Comité ne l'est pas.
    expect((await w.app.call('items.get', { id: w.meeting.id })).title).toBe('Réunion SECRET-M');
    await expect(w.app.call('projects.get', { id: w.comite.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await seenNames(w.app)).toEqual([]);
    const ov = await w.app.call('portfolio.overview', { today, includeClosed: true });
    const load = await w.app.call('portfolio.workload', { period: 'week', includeClosed: true });
    expect(ov.rows).toEqual([]);
    expect(load.projects).toEqual([]);
    expect(JSON.stringify([ov, load])).not.toMatch(/Comité|SECRET/);
  }, 60_000);

  it('N3 : `items.list` seul sur A-1, sans `items.get` — ni le nom de Travaux, ni une ligne, ni une charge', async () => {
    const w = await worldWithMeeting();
    await member(w.app, w.owner.id, 'Gaëlle', [group('portfolio'), listProjects, capability('items.list', { kind: 'object', objectId: w.a1.id })]);
    expect(await seenNames(w.app)).toEqual([]);
    const ov = await w.app.call('portfolio.overview', { today, includeClosed: true });
    const load = await w.app.call('portfolio.workload', { period: 'week', includeClosed: true });
    expect(ov.rows).toEqual([]);
    expect(ov.excluded).toEqual({ count: 0, statuses: [] });
    expect(load.projects).toEqual([]);
    expect(JSON.stringify([ov, load])).not.toMatch(/Travaux|Voirie|Comité|Phasé|Action en retard/);
    // Au décideur : la preuve de lecture étroite (`narrow`) exige l'objet lu — A-1 (liste seule) et D-1 ne la donnent pas,
    // port des invitations connu (aucune invitation) comme inconnu.
    const s = w.app.requireSession();
    const guests = w.app.modules.find((m) => m.meetingGuests)?.meetingGuests ?? null;
    const item = (id: string) => s.items.get(id);
    for (const port of [guests, null, undefined]) {
      const reads = readDecider(s, PORTFOLIO_READ, port);
      expect([reads.narrow(item(w.a1.id)), reads.narrow(item(w.d1.id)), reads.reads(item(w.a1.id))]).toEqual([false, false, false]);
    }
  }, 60_000);

  it('N4 : méthode à phases lue sans la fiche — ni phase, ni jalon de phase, ni code, ni dernière activité (le propriétaire, lui, les reçoit)', async () => {
    const w = await worldWithMeeting();
    const owner = (await w.app.call('portfolio.overview', { today })).rows.find((r) => r.projectId === w.phase.id)!;
    // Témoin : la phase courante et son jalon existent (« Cadrage », « Validation du cadrage »).
    expect(owner.phase).toMatchObject({ applicable: true, value: { label: 'Cadrage' } });
    expect(owner.nextMilestone).toMatchObject({ applicable: true, value: { label: 'Validation du cadrage', source: 'phase' } });
    await member(w.app, w.owner.id, 'Pha', [group('portfolio'), listProjects, readType('action', w.phase.id)]);
    expect(await seenNames(w.app)).toEqual(['Phasé']);
    const ov = await w.app.call('portfolio.overview', { today });
    expect(ov.rows.map((r) => r.name)).toEqual(['Phasé']);
    const row = ov.rows[0]!;
    expect({ code: row.code, phase: row.phase, nextMilestone: row.nextMilestone, lastActivity: row.lastActivity }).toEqual({
      code: null,
      phase: { applicable: false, reason: 'Étape réservée aux lecteurs du projet.' },
      nextMilestone: { applicable: true, value: null },
      lastActivity: null,
    });
    expect(JSON.stringify(ov)).not.toMatch(/Cadrage|cadrage|PHZ/);
    expect(row.progress.applicable && row.progress.value.counted).toBe(1);
  }, 60_000);

  it('ENVELOPPE (seconde relecture, MIN-1 / M4) : lignes budgétaires lues sans la fiche — ni enveloppe, ni alerte, ni dépassement tiré de l’enveloppe', async () => {
    const w = await worldWithMeeting();
    // Enveloppe (champ de la fiche) inférieure au prévu ; la ligne seule ne dépasse pas son prévu (engagé 900 ≤ 1 000).
    const card = (await w.app.call('projects.get', { id: w.travaux.id })).project;
    await w.app.call('projects.update', { id: w.travaux.id, rev: card.rev, fields: { ...card.fields, enveloppe_budgetaire: 777 } });
    await w.app.call('items.create', { projectId: w.travaux.id, typeKey: 'ligne_budgetaire', title: 'Ligne lue', fields: { montant_prevu: 1000, montant_engage: 900 } });
    // Témoin : pour le lecteur de la fiche, l'enveloppe fait le dépassement.
    const owner = (await w.app.call('portfolio.overview', { today })).rows.find((r) => r.projectId === w.travaux.id)!;
    expect(owner.budget.applicable && owner.budget.value.overrun).toBe(true);
    expect(JSON.stringify(owner.budget)).toMatch(/Enveloppe budgétaire/);
    await member(w.app, w.owner.id, 'Bea', [group('portfolio'), listProjects, readType('ligne_budgetaire', w.travaux.id)]);
    await expect(w.app.call('projects.get', { id: w.travaux.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await seenNames(w.app)).toEqual(['Travaux']);
    const row = (await w.app.call('portfolio.overview', { today })).rows.find((r) => r.projectId === w.travaux.id)!;
    expect(row.budget.applicable && { planned: row.budget.value.planned, committed: row.budget.value.committed }).toEqual({ planned: 1000, committed: 900 });
    expect(JSON.stringify(row.budget)).not.toMatch(/777|Enveloppe|enveloppe/);
    // Le bit `overrun` est tiré de la fiche non lue s'il est vrai ici : il doit rester faux.
    expect(row.budget.applicable && row.budget.value.overrun).toBe(false);
    expect(total(await w.app.call('portfolio.overview', { today }), 'budgetOverrun')).toBe('0');
  }, 60_000);

  it('PORT DES INVITATIONS (seconde relecture, MIN-2 / M1) : port qui lève ou inconnu — échec fermé, Comité jamais vu par G2', async () => {
    const w = await worldWithMeeting();
    const real = w.app.modules.find((m) => m.meetingGuests)?.meetingGuests ?? null;
    expect(real).not.toBeNull();
    const throwing = {
      ...real!,
      guestsOf: () => {
        throw new Error('port des invitations en panne');
      },
    };
    // Compte G2 de la matrice : invité à la réunion, `items.list` sur elle.
    const acc = await w.app.call('access.createAccount', { name: 'Gino' });
    const role = await w.app.call('access.createRole', { name: 'Rôle de Gino', permissions: [group('portfolio'), listProjects, capability('items.list', { kind: 'object', objectId: w.meeting.id })] });
    await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await w.app.call('meetings.addParticipant', { meetingId: w.meeting.id, accountId: acc.id });
    await w.app.call('access.selectAccount', { accountId: acc.id });
    expect(await seenNames(w.app)).toEqual([]);
    const s = w.app.requireSession();
    const names = (port: unknown) => {
      const svc = new PortfolioService(s, port as never);
      return { rows: svc.overview(today, true).rows.map((r) => r.name), shared: svc.workload('week', true).projects.map((p) => p.projectName) };
    };
    // Témoin de sensibilité : sans port (aucun module des réunions), l'invitation n'est pas écartée — Comité est rendu.
    expect(names(null).rows).toEqual(['Comité']);
    for (const [label, port] of [
      ['réel', real],
      ['inconnu', undefined],
      ['qui lève', throwing],
    ] as const) {
      expect({ label, ...names(port) }).toEqual({ label, rows: [], shared: [] });
    }
    // Au décideur : la preuve étroite de la réunion n'est jamais donnée par un port qui lève.
    expect(readDecider(s, PORTFOLIO_READ, throwing).narrow(s.items.get(w.meeting.id))).toBe(false);
  }, 60_000);
});

/**
 * Coût (mesure désactivée par défaut, comme le banc du portefeuille) : `PORTFOLIO_BENCH=1 npx vitest run
 * tests/integration/sec2a-portefeuille-totaux.test.ts -t "SEC-2a coût" --disableConsoleIntercept --silent=false`.
 * Premier calcul après une écriture (la synthèse gardée est invalidée), pour le mode individuel, le propriétaire et un
 * compte partiel (lit deux types sur quatre). Sans assertion temporelle.
 */
const ENABLED = !!process.env.PORTFOLIO_BENCH;
const SIZES = (process.env.PORTFOLIO_BENCH_SIZES ?? '30x400').split(',').map((x) => x.split('x').map(Number) as [number, number]);
const benchEnvs: TestEnv[] = [];
afterAll(() => benchEnvs.forEach((e) => e.cleanup()));

describe.skipIf(!ENABLED)('SEC-2a coût — portfolio.overview et workload après écriture', () => {
  for (const [projects, perProject] of SIZES) {
    it(`${projects} projets × ${perProject} objets`, async () => {
      const benchEnv = testEnv();
      benchEnvs.push(benchEnv);
      const app = benchEnv.makeApp();
      await app.call('workspace.create', { directory: join(benchEnv.workspacesDir, 'ws'), name: 'Bench' });
      const data = await buildPortfolioBench(app, projects, perProject);
      const first = data.ids[0]!;
      const runs = 7;
      const measure = async (label: string, call: () => Promise<unknown>) => {
        const t: number[] = [];
        for (let k = 0; k < runs; k++) {
          // Écriture sans effet sur les indicateurs : invalide la synthèse gardée.
          app.requireSession().db.run('CREATE TABLE IF NOT EXISTS bench_touch (n INTEGER)');
          app.requireSession().db.run('INSERT INTO bench_touch (n) VALUES (?)', k);
          const a = performance.now();
          await call();
          t.push(performance.now() - a);
        }
        t.sort((x, y) => x - y);
        return `| ${label} | ${t[Math.floor(runs / 2)]!.toFixed(1)} | ${t[runs - 1]!.toFixed(1)} |`;
      };
      const rows: string[] = [];
      const suite = async (who: string) => {
        rows.push(await measure(`${who} — overview`, () => app.call('portfolio.overview', { today: BENCH_TODAY })));
        rows.push(await measure(`${who} — workload (semaine)`, () => app.call('portfolio.workload', { period: 'week' })));
      };
      await suite('mode individuel');
      const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
      await suite('propriétaire');
      const acc = await app.call('access.createAccount', { name: 'Banc partiel' });
      const role = await app.call('access.createRole', {
        name: 'Banc partiel',
        permissions: [group('portfolio'), readType('decision'), readType('risque')],
      });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      await app.call('access.selectAccount', { accountId: acc.id });
      await suite('compte partiel (types decision, risque)');
      await app.call('access.selectAccount', { accountId: owner.id });
      const acc2 = await app.call('access.createAccount', { name: 'Banc portefeuille seul' });
      const role2 = await app.call('access.createRole', { name: 'Banc portefeuille seul', permissions: [group('portfolio')] });
      await app.call('access.assign', { accountId: acc2.id, roleId: role2.id, scope: WS });
      await app.call('access.selectAccount', { accountId: acc2.id });
      await suite('portefeuille seul');
      console.log(
        [`\n## SEC-2a — ${projects} × ${perProject} = ${data.items} objets, premier calcul après écriture (${runs} mesures, ms ; projet ${first.slice(0, 4)}…)`, '| Appel | médiane | max |', '|---|---:|---:|', ...rows].join(
          '\n',
        ),
      );
      expect(rows).toHaveLength(8);
    }, 1_800_000);
  }
});
