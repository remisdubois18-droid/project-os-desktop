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
import type { ServiceWriteInput } from '../../src/backend/modules/types';
import type { AccessPermission, AccessScope } from '../../src/core/contracts/api/access';
import type { PortfolioOverview } from '../../src/core/contracts/api/portfolio';
import { computeTotals } from '../../src/core/portfolio';
import { buildPortfolioBench, BENCH_TODAY } from '../../scripts/bench/portfolio-data';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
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
    let i = 0;
    for (const [label, permissions, scope] of configs) {
      await member(w.app, w.owner.id, `Compte ${++i}`, permissions, scope ?? WS);
      const seen = await seenNames(w.app);
      const all = await w.app.call('portfolio.overview', { today, includeClosed: true }).catch(() => null);
      const active = await w.app.call('portfolio.overview', { today }).catch(() => null);
      const load = await w.app.call('portfolio.workload', { period: 'week', includeClosed: true }).catch(() => null);
      const got = {
        rows: all ? all.rows.map((r) => r.name).sort() : seen,
        workload: load ? load.projects.map((p) => p.projectName).sort() : seen,
        excluded: active ? active.excluded.count : seen.filter((n) => statusOf.get(n) !== 'active').length,
        totals: all ? JSON.stringify(all.totals) === JSON.stringify(computeTotals(all.rows)) : true,
      };
      const want = { rows: seen, workload: seen, excluded: seen.filter((n) => statusOf.get(n) !== 'active').length, totals: true };
      if (JSON.stringify(got) !== JSON.stringify(want)) mismatches.push(`${label} : liste ${JSON.stringify(want)} ≠ portefeuille ${JSON.stringify(got)}`);
    }
    expect(mismatches).toEqual([]);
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
