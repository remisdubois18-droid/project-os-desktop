/**
 * EC-19 (lot R4 du chantier R) : banc NOUVEAU du portefeuille sur de gros espaces (le banc de F,
 * `portfolio-perf.test.ts`, reste inchangé). Deux parties :
 * - toujours exécutée : équivalence — sur un jeu moyen, `portfolio.overview` rend exactement le même résultat que la
 *   composition directe des fonctions pures (`computeProjectRow`, `computeTotals`) à partir de lectures fraîches,
 *   pour que toute optimisation (caches, lectures groupées) soit prouvée sans effet sur le résultat ;
 * - mesure, désactivée par défaut : `PORTFOLIO_BENCH=1 npx vitest run tests/integration/portfolio-bench.test.ts`
 *   (tailles : `PORTFOLIO_BENCH_SIZES="30x400,60x500"`), détail des étapes des indicateurs. Même moteur que Vitest
 *   (Node) ; la mesure dans le moteur d'Electron : `node scripts/bench/portfolio-electron.mjs` ; sous Windows : propriétaire.
 */
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { performance } from 'node:perf_hooks';
import { afterAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { computeBudget, resolveFinanceConfig } from '../../src/core/finance';
import { buildEdges, computeProjectRow, computeTotals, DEPENDENCY_KIND } from '../../src/core/portfolio';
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
