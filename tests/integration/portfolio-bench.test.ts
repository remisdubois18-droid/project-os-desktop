/**
 * EC-19 (lot R4 du chantier R) : banc NOUVEAU du portefeuille sur de gros espaces (le banc de F,
 * `portfolio-perf.test.ts`, reste inchangé). Deux parties :
 * - toujours exécutée : équivalence — sur un jeu moyen, `portfolio.overview` rend exactement le même résultat que la
 *   composition directe des fonctions pures (`computeProjectRow`, `computeTotals`) à partir de lectures fraîches,
 *   pour que toute optimisation (caches, lectures groupées) soit prouvée sans effet sur le résultat ;
 * - mesure, désactivée par défaut : `PORTFOLIO_BENCH=1 npx vitest run tests/integration/portfolio-bench.test.ts
 *   --disableConsoleIntercept --silent=false` (sans ces deux options, Vitest 5 n'affiche pas les tableaux, MC55-R-1 ;
 *   `-t "RW-R-2"` ou `-t "EC-19"` pour ne générer qu'un jeu par taille, MC55-R-5)
 *   (tailles : `PORTFOLIO_BENCH_SIZES="30x400,60x500"`), détail des étapes des indicateurs. Même moteur que Vitest
 *   (Node) ; la mesure dans le moteur d'Electron : `node scripts/bench/portfolio-electron.mjs` ; sous Windows : propriétaire.
 */
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { performance } from 'node:perf_hooks';
import { afterAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type {
  Indicator,
  PortfolioBudget,
  PortfolioItemRef,
  PortfolioMilestone,
  PortfolioOverview,
  PortfolioPhase,
  PortfolioProgress,
  PortfolioProjectRow,
  PortfolioRisks,
} from '../../src/core/contracts/api/portfolio';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit, type CockpitEntry } from '../../src/core/domain/cockpit';
import { computeBudget, resolveFinanceConfig } from '../../src/core/finance';
import { buildEdges, computeProjectRow, computeTotals, DEPENDENCY_KIND, type PortfolioPhasesView, type ProjectInput } from '../../src/core/portfolio';
import { computeRiskRegister, resolveRisksConfig } from '../../src/core/risks';
import { buildPortfolioBench, BENCH_TODAY } from '../../scripts/bench/portfolio-data';
import { DB_FILE } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

const ENABLED = !!process.env.PORTFOLIO_BENCH;
const SIZES = (process.env.PORTFOLIO_BENCH_SIZES ?? '30x400').split(',').map((s) => s.split('x').map(Number) as [number, number]);

const envs: TestEnv[] = [];
afterAll(() => envs.forEach((e) => e.cleanup()));

let lastDir = '';
async function freshApp(): Promise<BackendApp> {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp();
  lastDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: lastDir, name: 'Bench' });
  return app;
}

/** Composition directe, sans cache ni lecture groupée : référence de l'équivalence. */
function reference(app: BackendApp) {
  const s = app.requireSession();
  const projects = s.projects.list().filter((p) => p.status === 'active').sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const all = s.projects.list();
  const items = new Map(all.map((p) => [p.id, s.items.list({ projectId: p.id, includeDeleted: true })]));
  const byId = new Map([...items.values()].flat().map((i) => [i.id, i]));
  const defs = new Map(all.map((p) => [p.id, s.projects.methodOf(p)]));
  const links = projects.flatMap((p) => s.links.list({ projectId: p.id, kind: DEPENDENCY_KIND }));
  const edges = buildEdges(
    links,
    {
      item: (id) => {
        const it = byId.get(id);
        const project = it && all.find((p) => p.id === it.projectId);
        return it && project ? { item: it, def: defs.get(project.id)!, project } : null;
      },
    },
    BENCH_TODAY,
  );
  const conflicts = new Map<string, number>();
  for (const e of edges) if (e.conflicts.length) conflicts.set(e.downstream.projectId, (conflicts.get(e.downstream.projectId) ?? 0) + 1);
  const rows = projects.map((p) => {
    const def = defs.get(p.id)!;
    return computeProjectRow(
      {
        project: p,
        methodName: p.methodName,
        def,
        items: items.get(p.id)!.filter((i) => !i.deletedAt),
        phases: def.phases.length ? s.phases.overview(p.id) : null,
        lastEvent: s.history.list({ projectId: p.id, limit: 1 })[0] ?? null,
        dependencyConflicts: conflicts.get(p.id) ?? 0,
      },
      BENCH_TODAY,
    );
  });
  return { rows, totals: computeTotals(rows) };
}

/* ------------------------------------------------------------ oracle des règles (EC-19)
 * `computeProjectRow` calcule désormais les indicateurs en une seule passe avec des accès par clé. L'oracle
 * ci-dessous récrit la composition d'origine des modules (`computeCockpit`, `computeRiskRegister`,
 * `computeBudget`) dont les règles sont reprises : la ligne calculée doit lui être identique, champ à champ. */

const oNa = <T,>(reason: string): Indicator<T> => ({ applicable: false, reason });
const oOk = <T,>(value: T): Indicator<T> => ({ applicable: true, value });
const oRefOf = (e: CockpitEntry): PortfolioItemRef => ({ id: e.id, ref: e.ref, title: e.title, date: e.date });
const OPEN_CATEGORIES = ['todo', 'active', null];

function oraclePhase(def: MethodDefinition, phases: PortfolioPhasesView | null): Indicator<PortfolioPhase> {
  if (def.phases.length === 0 || !phases) return oNa('Sans objet : la méthode n’a pas d’étapes.');
  const index = phases.phases.findIndex((p) => p.key === phases.current);
  if (index < 0) return oOk({ key: null, label: 'Toutes les étapes sont passées', position: null, count: phases.phases.length });
  return oOk({ key: phases.current, label: phases.phases[index]!.label, position: index + 1, count: phases.phases.length });
}

function oracleMilestone(
  def: MethodDefinition,
  project: Project,
  phases: PortfolioPhasesView | null,
  next: CockpitEntry | null,
  noMilestoneType: boolean,
  today: string,
): Indicator<PortfolioMilestone | null> {
  if (phases && phases.current && phases.milestoneLabel) {
    const date = phases.phases.find((p) => p.key === phases.current)?.plannedEnd ?? null;
    return oOk({ label: phases.milestoneLabel, date, late: !!date && date < today && project.status === 'active', item: null, source: 'phase' });
  }
  if (!noMilestoneType) return oOk(next ? { label: next.title, date: next.date, late: false, item: oRefOf(next), source: 'item' } : null);
  if (def.phases.length > 0) return oOk(null);
  return oNa('Sans objet : la méthode n’a pas de jalons.');
}

function oracleProgress(cockpit: ReturnType<typeof computeCockpit>, def: MethodDefinition): Indicator<PortfolioProgress> {
  const workTypes = def.objectTypes.filter((t) => t.workflow && !t.traits.some((x) => x === 'risk' || x === 'cost'));
  if (workTypes.length === 0) return oNa('Sans objet : la méthode n’a pas d’éléments à suivre (hors risques et lignes budgétaires).');
  const byType = cockpit.progress.map((p) => ({ typeKey: p.typeKey, label: p.label, done: p.done, counted: p.total - p.cancelled }));
  const done = byType.reduce((a, t) => a + t.done, 0);
  const counted = byType.reduce((a, t) => a + t.counted, 0);
  return oOk({ done, counted, ratio: counted > 0 ? done / counted : null, byType });
}

function oracleRisks(def: MethodDefinition, items: Item[]): Indicator<PortfolioRisks> {
  const state = resolveRisksConfig(def);
  if (!state.config) {
    return oNa(state.issues.length ? 'La configuration des risques de la méthode est invalide.' : 'Sans objet : la méthode n’a pas de registre des risques.');
  }
  const levels = [...state.config.levels].sort((a, b) => a.min - b.min);
  const rank = (key: string) => levels.findIndex((l) => l.key === key);
  let open = 0;
  let unrated = 0;
  let best: { key: string; label: string; color: string | null; rank: number; items: PortfolioItemRef[] } | null = null;
  for (const cfg of state.config.types) {
    const reg = computeRiskRegister(def, state, items, { typeKey: cfg.typeKey, scope: 'open' });
    if (reg.typeKey !== cfg.typeKey) continue;
    for (const row of reg.rows) {
      if (!OPEN_CATEGORIES.includes(row.category)) continue;
      open++;
      if (!row.level) {
        unrated++;
        continue;
      }
      const r = rank(row.level.key);
      const ref: PortfolioItemRef = { id: row.id, ref: row.ref, title: row.title, date: null };
      if (!best || r > best.rank) best = { ...row.level, rank: r, items: [ref] };
      else if (r === best.rank) best.items.push(ref);
    }
  }
  return oOk({
    open,
    unrated,
    highest: best ? { key: best.key, label: best.label, color: best.color, count: best.items.length, isTopOfScale: best.rank === levels.length - 1 } : null,
    items: best?.items ?? [],
  });
}

function oracleBudget(def: MethodDefinition, items: Item[], project: Project): Indicator<PortfolioBudget> {
  const state = resolveFinanceConfig(def);
  if (!state.config?.budget) {
    return oNa(state.issues.length ? 'La configuration du budget ou de la charge de la méthode est invalide.' : 'La méthode du projet ne configure pas de budget.');
  }
  const b = computeBudget(def, state, items, project.fields);
  const has = (k: 'planned' | 'committed' | 'actual') => b.measures.find((m) => m.key === k)?.available ?? false;
  const overrun = b.lines.some((l) => !l.excluded && l.overruns.length > 0) || b.alerts.some((a) => a.level === 'danger');
  return oOk({
    currency: b.currency,
    planned: has('planned') ? b.totals.planned : null,
    committed: has('committed') ? b.totals.committed : null,
    actual: has('actual') ? b.totals.actual : null,
    overrun,
    alerts: b.alerts.map((a) => a.message),
    // CH-236 (BAO-8, D-271) : sorte lue sur le `kind` des alertes de `computeBudget` — calcul à part de `budgetIndicator`.
    paidOverrunKind: b.alerts.some((a) => a.kind === 'paid_overrun') ? 'paid_overrun' : b.alerts.some((a) => a.kind === 'paid_overrun_optional') ? 'paid_overrun_optional' : null,
  });
}

/** L'assemblage de `computeProjectRow` tel qu'il était avant EC-19 (une passe par module). */
function oracleRow(input: ProjectInput, today: string): PortfolioProjectRow {
  const { project, def, items } = input;
  const live = items.filter((i) => !i.deletedAt);
  // MANDAT-AUTONOMIE l3-5c (D-291 Q26) : exclusion de l'avancement seul, même règle que le tableau de bord (`computeCockpit(…, excluded)`).
  const cockpit = computeCockpit(def, live, today, input.progressExcluded);
  const hasDue = def.objectTypes.some((t) => t.workflow && t.roles?.due);
  const hasBlocked = def.workflows.some((w) => w.states.some((s) => s.blocked));
  const hasDecision = def.objectTypes.some((t) => t.traits.includes('decision'));
  return {
    projectId: project.id,
    code: project.code,
    name: project.name,
    status: project.status,
    methodKey: project.methodKey,
    methodName: input.methodName,
    methodVersion: project.methodVersion,
    phase: oraclePhase(def, input.phases),
    nextMilestone: oracleMilestone(def, project, input.phases, cockpit.nextMilestone, cockpit.noMilestoneType, today),
    progress: oracleProgress(cockpit, def),
    overdue: hasDue ? oOk(cockpit.overdue.map(oRefOf)) : oNa('Sans objet : la méthode ne donne pas d’échéance à ses éléments.'),
    blocked: hasBlocked ? oOk(cockpit.blocked.map(oRefOf)) : oNa('Sans objet : la méthode n’a pas d’état « bloqué ».'),
    pendingDecisions: hasDecision ? oOk(cockpit.pendingDecisions.map(oRefOf)) : oNa('Sans objet : la méthode n’a pas de type de décision.'),
    risks: oracleRisks(def, live),
    budget: oracleBudget(def, live, project),
    dependencyConflicts: input.dependencyConflicts,
    lastActivity: input.lastEvent ? { at: input.lastEvent.at, actorName: input.lastEvent.actorName, summary: input.lastEventSummary ?? input.lastEvent.action } : null,
    tabs: {
      phase: 'phases',
      nextMilestone: def.phases.length > 0 ? 'phases' : 'cockpit',
      progress: 'cockpit',
      overdue: 'cockpit',
      blocked: 'cockpit',
      pendingDecisions: 'cockpit',
      risks: 'tab:risks',
      budget: 'tab:finance',
      dependencies: 'tab:dependencies',
      lastActivity: 'history',
    },
  };
}

describe('portefeuille : équivalence des optimisations (EC-19)', () => {
  it('overview identique à la composition directe des fonctions pures (hors libellé du dernier événement)', async () => {
    const app = await freshApp();
    await buildPortfolioBench(app, 9, 60);
    const o = await app.call('portfolio.overview', { today: BENCH_TODAY });
    const ref = reference(app);
    const strip = (r: (typeof ref.rows)[number]) => ({ ...r, lastActivity: r.lastActivity ? { ...r.lastActivity, summary: '' } : null });
    expect(o.rows.map(strip)).toEqual(ref.rows.map(strip));
    expect(o.totals).toEqual(ref.totals);
  }, 120_000);

  it('computeProjectRow identique à la composition des modules (oracle : cockpit, registre des risques, budget)', async () => {
    const app = await freshApp();
    await buildPortfolioBench(app, 9, 40);
    const s = app.requireSession();
    let changed = 0;
    for (const p of s.projects.list()) {
      const def = s.projects.methodOf(p);
      const items = s.items.list({ projectId: p.id, includeDeleted: true });
      const input: ProjectInput = {
        project: p,
        methodName: p.methodName,
        def,
        items,
        phases: def.phases.length ? s.phases.overview(p.id) : null,
        lastEvent: null,
        dependencyConflicts: 0,
      };
      expect(computeProjectRow(input, BENCH_TODAY), `ligne du projet ${p.name}`).toEqual(oracleRow(input, BENCH_TODAY));
      // MANDAT-AUTONOMIE l3-5c : cas `excluded` — un élément sur trois retiré de l'avancement (supprimés et inconnus compris), puis vide.
      const excluded = new Set([...items.filter((_, k) => k % 3 === 0).map((i) => i.id), 'inconnu']);
      const withExcluded: ProjectInput = { ...input, progressExcluded: excluded };
      expect(computeProjectRow(withExcluded, BENCH_TODAY), `ligne du projet ${p.name} (exclusion)`).toEqual(oracleRow(withExcluded, BENCH_TODAY));
      expect(computeProjectRow({ ...input, progressExcluded: new Set() }, BENCH_TODAY)).toEqual(computeProjectRow(input, BENCH_TODAY));
      if (JSON.stringify(computeProjectRow(withExcluded, BENCH_TODAY).progress) !== JSON.stringify(computeProjectRow(input, BENCH_TODAY).progress)) changed++;
    }
    // Le cas d'exclusion n'est pas vide : l'avancement change pour au moins un projet.
    expect(changed).toBeGreaterThan(0);
  }, 120_000);
});

describe('portefeuille : synthèse gardée tant que la base ne change pas (EC-19)', () => {
  it('rend une copie ; recalcule après une écriture locale, une écriture d’une autre connexion, un autre jour ou filtre', async () => {
    const app = await freshApp();
    const data = await buildPortfolioBench(app, 3, 20);
    const first = await app.call('portfolio.overview', { today: BENCH_TODAY });
    const again = await app.call('portfolio.overview', { today: BENCH_TODAY });
    expect(again).toEqual(first);
    expect(again).not.toBe(first);
    // La copie rendue peut être modifiée par l'appelant sans altérer la suivante.
    again.rows[0]!.name = 'modifié par l’appelant';
    expect((await app.call('portfolio.overview', { today: BENCH_TODAY })).rows[0]!.name).toBe(first.rows[0]!.name);

    // Écriture locale (API) : prise en compte.
    const { project: p } = await app.call('projects.get', { id: data.ids[0]! });
    await app.call('projects.update', { id: p.id, rev: p.rev, name: 'Projet renommé' });
    expect((await app.call('portfolio.overview', { today: BENCH_TODAY })).rows.map((r) => r.name)).toContain('Projet renommé');

    // Écriture validée par une autre connexion SQLite sur le même fichier : prise en compte.
    const other = new DatabaseSync(join(lastDir, DB_FILE));
    try {
      other.prepare('UPDATE projects SET name = ? WHERE id = ?').run('Renommé ailleurs', data.ids[1]!);
    } finally {
      other.close();
    }
    expect((await app.call('portfolio.overview', { today: BENCH_TODAY })).rows.map((r) => r.name)).toContain('Renommé ailleurs');

    // Autre date du jour, autre filtre : clés distinctes.
    expect((await app.call('portfolio.overview', { today: '2027-01-01' })).today).toBe('2027-01-01');
    expect((await app.call('portfolio.overview', { today: BENCH_TODAY, includeClosed: true })).includeClosed).toBe(true);
    // Toujours identique au calcul complet après ces changements.
    const o = await app.call('portfolio.overview', { today: BENCH_TODAY });
    const ref = reference(app);
    const strip = (r: (typeof ref.rows)[number]) => ({ ...r, lastActivity: r.lastActivity ? { ...r.lastActivity, summary: '' } : null });
    expect(o.rows.map(strip)).toEqual(ref.rows.map(strip));
  }, 120_000);
});

describe.skipIf(!ENABLED)('portefeuille : mesure (EC-19)', () => {
  for (const [projects, perProject] of SIZES) {
    it(`${projects} projets × ${perProject} objets`, async () => {
      const app = await freshApp();
      const data = await buildPortfolioBench(app, projects, perProject);
      const s = app.requireSession();
      const med = async (fn: () => unknown, runs = 7) => {
        await fn();
        const t: number[] = [];
        for (let i = 0; i < runs; i++) {
          const a = performance.now();
          await fn();
          t.push(performance.now() - a);
        }
        return t.sort((x, y) => x - y)[Math.floor(runs / 2)]!;
      };
      const parts = new Map<string, number>();
      const time = <T,>(k: string, f: () => T): T => {
        const a = performance.now();
        const r = f();
        parts.set(k, (parts.get(k) ?? 0) + performance.now() - a);
        return r;
      };
      for (const p of s.projects.list()) {
        const def = s.projects.methodOf(p);
        const live = s.items.list({ projectId: p.id });
        time('cockpit (computeCockpit)', () => computeCockpit(def, live, BENCH_TODAY));
        const rs = resolveRisksConfig(def);
        for (const cfg of rs.config?.types ?? []) time('risques (computeRiskRegister)', () => computeRiskRegister(def, rs, live, { typeKey: cfg.typeKey, scope: 'open' }));
        const fs = resolveFinanceConfig(def);
        time('budget (computeBudget)', () => computeBudget(def, fs, live, p.fields));
        time('ligne complète (computeProjectRow)', () =>
          computeProjectRow({ project: p, methodName: p.methodName, def, items: live, phases: null, lastEvent: null, dependencyConflicts: 0 }, BENCH_TODAY),
        );
      }
      const overview = await med(() => app.call('portfolio.overview', { today: BENCH_TODAY }));
      // À froid : une écriture avant chaque appel (le calcul complet est refait).
      let n = 0;
      const touch = () => s.db.run('UPDATE projects SET description = ? WHERE id = ?', `banc ${n++}`, data.ids[0]!);
      const cold = await med(async () => {
        touch();
        return app.call('portfolio.overview', { today: BENCH_TODAY });
      });
      console.log(
        [
          `\n## ${projects} × ${perProject} = ${data.items} objets, ${data.links} dépendances — portfolio.overview médiane ${overview.toFixed(1)} ms sans changement, ${cold.toFixed(1)} ms après une écriture`,
          '| Étape (un passage) | ms |',
          '|---|---:|',
          ...[...parts].map(([k, v]) => `| ${k} | ${v.toFixed(1)} |`),
        ].join('\n'),
      );
      expect(overview).toBeGreaterThan(0);
    }, 900_000);
  }
});

/**
 * RW-R-2 (recette Windows du 2026-10-04) : chaque appel du portefeuille mesuré de deux façons, face au seuil de 200 ms
 * d'UC-21, sans assertion stricte (mesure désactivée par défaut, comme ci-dessus) :
 * - « premier calcul après modification » : une vraie écriture par l'API (`items.update`, hors chronométrage) avant
 *   chaque appel, ce qui invalide la synthèse gardée de `portfolio.overview` ;
 * - « appels répétés » : base inchangée, après un échauffement (la synthèse gardée sert alors).
 * Seul `portfolio.overview` garde un résultat ; les autres appels recalculent à chaque fois (les deux mesures doivent
 * alors être proches).
 */
describe.skipIf(!ENABLED)('portefeuille : premier calcul après modification et appels répétés (RW-R-2)', () => {
  const THRESHOLD = 200;
  for (const [projects, perProject] of SIZES) {
    it(`${projects} projets × ${perProject} objets`, async () => {
      const app = await freshApp();
      const data = await buildPortfolioBench(app, projects, perProject);
      const first = data.ids[data.ids.length - 1]!;
      let target = (await app.call('items.list', { projectId: data.ids[0]! }))[0]!;
      let n = 0;
      const write = async () => {
        target = await app.call('items.update', { id: target.id, rev: target.rev, title: `Modifié ${n++}` });
      };
      const stats = (t: number[]) => {
        const s = [...t].sort((a, b) => a - b);
        return { median: s[Math.floor(s.length / 2)]!, max: s[s.length - 1]! };
      };
      const runs = 7;
      // `check` : contrôle non temporel du résultat rendu après l'écriture (MC55-R-2).
      const afterWrite = async (fn: () => Promise<unknown>, check?: (result: unknown) => void) => {
        const t: number[] = [];
        for (let i = 0; i < runs; i++) {
          await write();
          const a = performance.now();
          const result = await fn();
          t.push(performance.now() - a);
          check?.(result);
        }
        return stats(t);
      };
      const repeated = async (fn: () => Promise<unknown>) => {
        await fn();
        const t: number[] = [];
        for (let i = 0; i < runs; i++) {
          const a = performance.now();
          await fn();
          t.push(performance.now() - a);
        }
        return stats(t);
      };
      const calls: [string, () => Promise<unknown>][] = [
        ['portfolio.overview', () => app.call('portfolio.overview', { today: BENCH_TODAY })],
        ['portfolio.dependencies (ensemble)', () => app.call('portfolio.dependencies', { today: BENCH_TODAY })],
        ['portfolio.dependencies (1 projet)', () => app.call('portfolio.dependencies', { today: BENCH_TODAY, projectId: first })],
        ['portfolio.targets (recherche)', () => app.call('portfolio.targets', { projectId: first, query: 'action 1' })],
        ['portfolio.workload (semaine)', () => app.call('portfolio.workload', { period: 'week' })],
        ['portfolio.workload (mois)', () => app.call('portfolio.workload', { period: 'month' })],
      ];
      const rows: string[] = [];
      // Garde de l'invalidation (MC55-R-2) : après chaque écriture, la synthèse rendue montre la dernière modification
      // (dernier événement du projet modifié), donc elle a été recalculée et ne vient pas de la synthèse gardée.
      const overviewSeesWrite = (result: unknown) => {
        const row = (result as PortfolioOverview).rows.find((r) => r.projectId === data.ids[0]);
        expect(row).toBeDefined();
        expect(row?.lastActivity?.summary).toContain(`Modifié ${n - 1}`);
      };
      for (const [name, fn] of calls) {
        const cold = await afterWrite(fn, name === 'portfolio.overview' ? overviewSeesWrite : undefined);
        const warm = await repeated(fn);
        const over = [cold.median > THRESHOLD ? 'après modification' : '', warm.median > THRESHOLD ? 'répété' : ''].filter(Boolean).join(', ') || 'non';
        rows.push(`| ${name} | ${cold.median.toFixed(1)} | ${cold.max.toFixed(1)} | ${warm.median.toFixed(1)} | ${warm.max.toFixed(1)} | ${over} |`);
      }
      console.log(
        [
          `\n## RW-R-2 — ${projects} × ${perProject} = ${data.items} objets, ${data.links} dépendances (${runs} mesures, ms)`,
          `| Appel | après modification, médiane | après modification, max | répété, médiane | répété, max | médiane > ${THRESHOLD} ms |`,
          '|---|---:|---:|---:|---:|---|',
          ...rows,
        ].join('\n'),
      );
      expect(rows).toHaveLength(calls.length);
    }, 1_800_000);
  }
});

/**
 * Chantier SEC, correctif D (conception §1.5, §3.D) : `portfolio.targets` décide la lecture de chaque candidat avant la
 * limite (`session.checkServiceWrite`, sans trace). Coût mesuré pour un compte partiel en équipe — il lit les projets et
 * deux types sur quatre (`decision`, `risque` : ~20 % des objets des méthodes riches), les autres objets lui sont cachés
 * et passent par une décision objet par objet (refus) —, face au seuil proposé de 300 ms (médiane) ; au-delà, port de
 * lecture par lots (H-7, hors zone). Sans assertion temporelle stricte (mesure désactivée par défaut, comme RW-R-2) ;
 * contrôle non temporel : la réponse égale la liste du propriétaire filtrée aux objets des types lus.
 */
describe.skipIf(!ENABLED)('portefeuille : portfolio.targets d’un compte partiel (SEC D)', () => {
  const THRESHOLD = 300;
  for (const [projects, perProject] of SIZES) {
    it(`${projects} projets × ${perProject} objets`, async () => {
      const app = await freshApp();
      const data = await buildPortfolioBench(app, projects, perProject);
      const first = data.ids[data.ids.length - 1]!;
      const calls: [string, Record<string, unknown>][] = [
        ['recherche « action 1 » (candidats presque tous cachés)', { query: 'action 1' }],
        ['recherche « 1 », limite 200', { query: '1', limit: 200 }],
        ['sans recherche, limite 200', { limit: 200 }],
      ];
      const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
      const reference = new Map<string, Awaited<ReturnType<typeof app.call<'portfolio.targets'>>>>();
      for (const [name, extra] of calls) reference.set(name, await app.call('portfolio.targets', { projectId: first, limit: 200, ...extra }));
      const s = app.requireSession();
      const readTypes = new Set(['decision', 'risque']);
      const readable = new Set(s.projects.list().flatMap((p) => s.items.list({ projectId: p.id }).filter((i) => readTypes.has(i.typeKey)).map((i) => i.id)));
      const WS = { kind: 'workspace' } as const;
      const read = (typeKey: string) => ({ grant: { kind: 'nature' as const, nature: 'read' as const }, scope: { kind: 'type' as const, typeKey } });
      const acc = await app.call('access.createAccount', { name: 'Banc partiel' });
      const role = await app.call('access.createRole', {
        name: 'Banc partiel',
        permissions: [
          { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
          { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS },
          read('decision'),
          read('risque'),
        ],
      });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      await app.call('access.selectAccount', { accountId: acc.id });
      expect(owner.id).not.toBe(acc.id);
      const runs = 7;
      const rows: string[] = [];
      for (const [name, extra] of calls) {
        const params = { projectId: first, ...extra };
        const seen = await app.call('portfolio.targets', params);
        const lim = (extra.limit as number | undefined) ?? 50;
        const ref = reference.get(name)!;
        // Liste du propriétaire coupée à 200 (borne du contrat) : égalité exacte seulement si elle est complète.
        if (ref.length < 200) expect(seen.map((t) => t.itemId), name).toEqual(ref.filter((t) => readable.has(t.itemId)).slice(0, lim).map((t) => t.itemId));
        else expect(seen.every((t) => readable.has(t.itemId)) && seen.length <= lim, name).toBe(true);
        const t: number[] = [];
        for (let i = 0; i < runs; i++) {
          const a = performance.now();
          await app.call('portfolio.targets', params);
          t.push(performance.now() - a);
        }
        t.sort((x, y) => x - y);
        const median = t[Math.floor(runs / 2)]!;
        rows.push(`| ${name} | ${seen.length} | ${median.toFixed(1)} | ${t[runs - 1]!.toFixed(1)} | ${median > THRESHOLD ? 'oui' : 'non'} |`);
      }
      console.log(
        [
          `\n## SEC D — portfolio.targets, compte partiel — ${projects} × ${perProject} = ${data.items} objets (${runs} mesures, ms)`,
          `| Appel | cibles rendues | médiane | max | médiane > ${THRESHOLD} ms |`,
          '|---|---:|---:|---:|---|',
          ...rows,
        ].join('\n'),
      );
      expect(rows).toHaveLength(calls.length);
    }, 1_800_000);
  }
});
