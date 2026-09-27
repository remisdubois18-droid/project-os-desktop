/**
 * Mesure de performance du portefeuille (UC-21) — scénario reproductible, désactivé par défaut.
 * Lancement : `PORTFOLIO_BENCH=1 npx vitest run tests/integration/portfolio-perf.test.ts`
 * (tailles : `PORTFOLIO_BENCH_SIZES="5x100,12x250,30x400"` = projets × objets par projet).
 *
 * Jeu généré par l'API réelle (SQLite temporaire, mêmes transactions que l'application) : méthodes alternées
 * d'exemple de pilotage (simple et par phases, importées explicitement) et `builtin.blank` ; par projet, ~70 % d'actions (15 ressources,
 * charge, dates sur six mois, un peu de retard et de blocage), ~10 % de décisions, ~10 % de risques cotés,
 * ~10 % de lignes budgétaires (méthodes qui ont ces types) ; ~5 % des actions dépendent d'une action d'un autre projet.
 * Chaque appel est mesuré 7 fois après un appel d'échauffement ; on rapporte la médiane et le maximum.
 */
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { afterAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildEdges, computeProjectRow, DEPENDENCY_KIND } from '../../src/core/portfolio';
import { computeWorkload, resolveFinanceConfig } from '../../src/core/finance';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const ENABLED = !!process.env.PORTFOLIO_BENCH;
const SIZES = (process.env.PORTFOLIO_BENCH_SIZES ?? '5x100,12x250,30x400').split(',').map((s) => s.split('x').map(Number) as [number, number]);
const TODAY = '2026-09-26';
const PEOPLE = ['Alice', 'Bruno', 'Chloé', 'David', 'Emma', 'Farid', 'Gaëlle', 'Hugo', 'Inès', 'Jules', 'Karim', 'Léa', 'Marc', 'Nadia', 'Olivier'];
// Les méthodes fournies n'ont plus de risques, budget ni charge d'exemple (retrait avant diffusion) : méthodes d'exemple
// importées explicitement pour les jeux « riches ».
const METHODS = [
  { key: 'exemple.simple_pilotage', version: '1.0.0', rich: true, phases: false },
  { key: 'exemple.phases_pilotage', version: '1.0.0', rich: true, phases: true },
  { key: 'builtin.blank', version: '1.0.0', rich: false, phases: false },
];

let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
const day = (offset: number) => new Date(Date.UTC(2026, 8, 26 + offset)).toISOString().slice(0, 10);

async function build(app: BackendApp, projects: number, perProject: number) {
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  const ids: string[] = [];
  const actionsByProject: string[][] = [];
  for (let p = 0; p < projects; p++) {
    const m = METHODS[p % METHODS.length]!;
    const id = (await app.call('projects.create', { name: `Projet ${String(p + 1).padStart(2, '0')}`, methodKey: m.key, methodVersion: m.version })).id;
    ids.push(id);
    const actions: string[] = [];
    for (let i = 0; i < perProject; i++) {
      const r = rnd();
      if (!m.rich || r < 0.7) {
        const start = Math.floor(rnd() * 180) - 30;
        const fields: Record<string, string | number> = m.rich
          ? { responsable: pick(PEOPLE), charge: 1 + Math.floor(rnd() * 8), debut: day(start), echeance: day(start + 3 + Math.floor(rnd() * 20)) }
          : { echeance: day(start) };
        const a = await app.call('items.create', { projectId: id, typeKey: 'action', title: `Action ${i}`, fields });
        actions.push(a.id);
        if (m.rich && rnd() < 0.05) await app.call('items.transition', { id: a.id, rev: a.rev, to: 'bloquee' });
      } else if (r < 0.8) {
        await app.call('items.create', { projectId: id, typeKey: 'decision', title: `Décision ${i}` });
      } else if (r < 0.9) {
        await app.call('items.create', {
          projectId: id,
          typeKey: 'risque',
          title: `Risque ${i}`,
          fields: { probabilite: pick(['rare', 'possible', 'probable', 'quasi_certain']), impact: pick(['faible', 'modere', 'fort', 'critique']) },
        });
      } else {
        const planned = 1000 + Math.floor(rnd() * 9000);
        await app.call('items.create', { projectId: id, typeKey: 'ligne_budgetaire', title: `Ligne ${i}`, fields: { montant_prevu: planned, montant_engage: Math.floor(planned * rnd() * 1.2) } });
      }
    }
    actionsByProject.push(actions);
  }
  let links = 0;
  for (let p = 1; p < projects; p++) {
    for (const from of actionsByProject[p]!.filter(() => rnd() < 0.05)) {
      const other = actionsByProject[Math.floor(rnd() * p)]!;
      if (!other.length) continue;
      await app.call('links.create', { projectId: ids[p]!, fromId: from, toId: pick(other), kind: 'depends_on' }).then(
        () => links++,
        () => undefined, // cycle éventuel refusé : ignoré
      );
    }
  }
  return { ids, links, items: projects * perProject };
}

async function measure(fn: () => Promise<unknown>, runs = 7): Promise<{ median: number; max: number }> {
  await fn();
  const t: number[] = [];
  for (let i = 0; i < runs; i++) {
    const s = performance.now();
    await fn();
    t.push(performance.now() - s);
  }
  t.sort((a, b) => a - b);
  return { median: t[Math.floor(t.length / 2)]!, max: t[t.length - 1]! };
}

const envs: TestEnv[] = [];
afterAll(() => envs.forEach((e) => e.cleanup()));

describe.skipIf(!ENABLED)('performance du portefeuille (mesure)', () => {
  for (const [projects, perProject] of SIZES) {
    it(`${projects} projets × ${perProject} objets`, async () => {
      const env = testEnv();
      envs.push(env);
      const app = env.makeApp();
      await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Bench' });
      const s0 = performance.now();
      const data = await build(app, projects, perProject);
      const setup = performance.now() - s0;
      const first = data.ids[data.ids.length - 1]!;
      const rows: [string, { median: number; max: number }][] = [
        ['projects.list (référence noyau)', await measure(() => app.call('projects.list'))],
        ['finance.workload (1 projet, référence E)', await measure(() => app.call('finance.workload', { projectId: data.ids[0]! }))],
        ['portfolio.overview', await measure(() => app.call('portfolio.overview', { today: TODAY }))],
        ['portfolio.dependencies (ensemble)', await measure(() => app.call('portfolio.dependencies', { today: TODAY }))],
        ['portfolio.dependencies (1 projet)', await measure(() => app.call('portfolio.dependencies', { today: TODAY, projectId: first }))],
        ['portfolio.targets (recherche)', await measure(() => app.call('portfolio.targets', { projectId: first, query: 'action 1' }))],
        ['portfolio.workload (semaine)', await measure(() => app.call('portfolio.workload', { period: 'week' }))],
        ['portfolio.workload (mois)', await measure(() => app.call('portfolio.workload', { period: 'month' }))],
      ];
      // Décomposition de portfolio.overview : mêmes étapes que le service, chronométrées une à une (3e passage).
      const sess = app.requireSession();
      const parts = new Map<string, number>();
      const time = <T,>(k: string, f: () => T): T => {
        const t = performance.now();
        const r = f();
        parts.set(k, (parts.get(k) ?? 0) + performance.now() - t);
        return r;
      };
      for (let pass = 0; pass < 3; pass++) {
        parts.clear();
        const list = time('projects.list (compteurs par projet)', () => sess.projects.list());
        const items = new Map(list.map((p) => [p.id, time('items.list (tous les objets)', () => sess.items.list({ projectId: p.id, includeDeleted: true }))]));
        const byId = new Map([...items.values()].flat().map((i) => [i.id, i]));
        const links = time('links.list (par projet)', () => list.flatMap((p) => sess.links.list({ projectId: p.id, kind: DEPENDENCY_KIND })));
        const projById = new Map(list.map((p) => [p.id, { project: p, def: sess.projects.methodOf(p) }]));
        time('conflits de dépendance (calcul pur)', () =>
          buildEdges(links, { item: (id) => { const it = byId.get(id); const pr = it && projById.get(it.projectId); return it && pr ? { item: it, ...pr } : null; } }, TODAY),
        );
        for (const p of list) {
          const def = time('définition de méthode', () => sess.projects.methodOf(p));
          const phases = def.phases.length ? time('phases.overview', () => sess.phases.overview(p.id)) : null;
          const last = time('history.list (dernier événement)', () => sess.history.list({ projectId: p.id, limit: 1 })[0] ?? null);
          time('indicateurs (calcul pur : cockpit, risques, budget)', () =>
            computeProjectRow({ project: p, methodName: p.methodName, def, items: items.get(p.id)!.filter((i) => !i.deletedAt), phases, lastEvent: last, dependencyConflicts: 0 }, TODAY),
          );
          time('charge (calcul pur Finance, pour comparaison)', () => computeWorkload(def, resolveFinanceConfig(def), items.get(p.id)!));
        }
      }
      console.log(['| Étape (overview, 1 passage) | ms |', '|---|---:|', ...[...parts].map(([k, v]) => `| ${k} | ${v.toFixed(1)} |`)].join('\n'));
      const o = await app.call('portfolio.overview', { today: TODAY });
      const w = await app.call('portfolio.workload', { period: 'week' });
      console.log(
        [
          `\n## ${projects} projets × ${perProject} objets = ${data.items} objets, ${data.links} dépendances entre projets (génération : ${(setup / 1000).toFixed(1)} s)`,
          `Résultat : ${o.rows.length} lignes, ${w.groups[0]?.periods.length ?? 0} semaines, ${w.groups[0]?.resources.length ?? 0} ressources`,
          '| Appel | médiane (ms) | max (ms) |',
          '|---|---:|---:|',
          ...rows.map(([n, r]) => `| ${n} | ${r.median.toFixed(1)} | ${r.max.toFixed(1)} |`),
        ].join('\n'),
      );
      expect(o.rows).toHaveLength(projects);
    }, 600_000);
  }
});
