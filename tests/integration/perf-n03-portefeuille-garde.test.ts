/**
 * PERF-N03 (audit du 2026-12-16) — charge partagée, dépendances et recherche de cibles du portefeuille gardées tant que la base
 * n'a pas changé. Le résultat gardé est identique au calcul complet (mémoire vidée), rendu en copie, oublié à toute écriture
 * (locale ou d'une autre connexion) ; les entrées de la charge gardées entre deux périodes ne sont jamais modifiées par le calcul.
 */
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PortfolioService } from '../../src/backend/modules/portfolio/service';
import { buildPortfolioBench, BENCH_TODAY } from '../../scripts/bench/portfolio-data';
import { openWorkspaceDb, testEnv, type TestEnv } from '../helpers/backend';

const envs: TestEnv[] = [];
afterAll(() => envs.forEach((e) => e.cleanup()));

async function bench(): Promise<{ app: BackendApp; ids: string[]; dir: string; settings: string }> {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Bench' });
  const data = await buildPortfolioBench(app, 4, 30);
  return { app, ids: data.ids, dir, settings: env.settingsDir };
}

/** Service du portefeuille de la session (celui des appels), pour vider sa mémoire. */
const portfolio = (app: BackendApp): PortfolioService => app.requireSession().service('portfolio', () => undefined as never) as PortfolioService;
/** Oublie tout ce que le portefeuille garde (résultats, lectures partagées, éléments par projet) : calcul complet au prochain appel. */
const forget = (app: BackendApp): void => {
  const svc = portfolio(app) as unknown as { kept: Map<string, unknown>; shared: unknown; items: { byProject: Map<string, unknown>; stamp: string } };
  svc.kept.clear();
  svc.shared = null;
  svc.items.byProject.clear();
  svc.items.stamp = '';
};
/** Éléments gardés par projet (PERF-N03). */
const snapshotItems = (app: BackendApp): Map<string, { items: unknown[] }> =>
  (portfolio(app) as unknown as { items: { byProject: Map<string, { items: unknown[] }> } }).items.byProject;

function deepFreeze(v: unknown, seen = new Set<unknown>()): void {
  if (v === null || typeof v !== 'object' || seen.has(v)) return;
  seen.add(v);
  if (v instanceof Map) for (const pair of v) for (const x of pair) deepFreeze(x, seen);
  if (v instanceof Set) for (const x of v) deepFreeze(x, seen);
  for (const x of Object.values(v)) deepFreeze(x, seen);
  Object.freeze(v);
}

describe('PERF-N03 : lectures du portefeuille gardées', () => {
  it('charge partagée : identique au calcul complet, par période, en copie ; entrées jamais modifiées', async () => {
    const { app } = await bench();
    const week = await app.call('portfolio.workload', { period: 'week' });
    // Entrées gardées gelées : un calcul qui les modifierait lèverait (module strict).
    for (const [k, v] of (portfolio(app) as unknown as { kept: Map<string, unknown> }).kept) if (k.startsWith('workload-base|')) deepFreeze(v);
    const month = await app.call('portfolio.workload', { period: 'month' });
    const weekAgain = await app.call('portfolio.workload', { period: 'week' });
    expect(weekAgain).toEqual(week);
    expect(weekAgain).not.toBe(week);
    forget(app);
    expect(await app.call('portfolio.workload', { period: 'month' })).toEqual(month);
    expect(await app.call('portfolio.workload', { period: 'week' })).toEqual(week);
    // Copie : modifier la réponse ne change pas la suivante.
    const changed = await app.call('portfolio.workload', { period: 'week' });
    (changed as unknown as { rows?: unknown[] }).rows?.splice(0);
    expect(await app.call('portfolio.workload', { period: 'week' })).toEqual(week);
  }, 120_000);

  it('dépendances et cibles : identiques au calcul complet ; recherche, limite, élément exclu inchangés', async () => {
    const { app, ids } = await bench();
    const calls = async () => ({
      all: await app.call('portfolio.dependencies', { today: BENCH_TODAY }),
      one: await app.call('portfolio.dependencies', { today: BENCH_TODAY, projectId: ids[0]! }),
      t1: await app.call('portfolio.targets', { projectId: ids[1]!, query: 'action 1' }),
      t2: await app.call('portfolio.targets', { projectId: ids[1]!, query: 'ACTION', limit: 7 }),
      t3: await app.call('portfolio.targets', { projectId: ids[1]! }),
    });
    const first = await calls();
    expect(first.t2).toHaveLength(7);
    const fromId = first.t3[0]!.itemId;
    const without = await app.call('portfolio.targets', { projectId: ids[1]!, fromId });
    expect(without.map((t) => t.itemId)).not.toContain(fromId);
    const kept = await calls();
    expect(kept).toEqual(first);
    forget(app);
    expect(await calls()).toEqual(first);
    forget(app);
    expect(await app.call('portfolio.targets', { projectId: ids[1]!, fromId })).toEqual(without);
    // Projet inconnu : toujours refusé.
    await expect(app.call('portfolio.targets', { projectId: 'inconnu' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  }, 120_000);

  it('oublié à toute écriture, locale ou d’une autre connexion', async () => {
    const { app, ids, dir, settings } = await bench();
    const before = await app.call('portfolio.targets', { projectId: ids[0]!, query: 'renommé' });
    expect(before).toEqual([]);
    const item = (await app.call('items.list', { projectId: ids[0]! }))[0]!;
    await app.call('items.update', { id: item.id, rev: item.rev, title: 'Élément renommé ici' });
    expect((await app.call('portfolio.targets', { projectId: ids[0]!, query: 'renommé' })).map((t) => t.title)).toEqual(['Élément renommé ici']);
    const other = openWorkspaceDb(dir, settings);
    try {
      other.run('UPDATE items SET title = ? WHERE id = ?', 'Élément renommé ailleurs', item.id);
    } finally {
      other.close();
    }
    expect((await app.call('portfolio.targets', { projectId: ids[0]!, query: 'renommé' })).map((t) => t.title)).toEqual(['Élément renommé ailleurs']);
    const w1 = await app.call('portfolio.workload', { period: 'week' });
    const it2 = (await app.call('items.list', { projectId: ids[0]! }))[1]!;
    await app.call('items.delete', { id: it2.id, rev: it2.rev });
    const w2 = await app.call('portfolio.workload', { period: 'week' });
    forget(app);
    expect(await app.call('portfolio.workload', { period: 'week' })).toEqual(w2);
    expect(w1).toBeDefined();
    // Dates imposées (D-555) : écrites sans changer la révision, elles sont relues quand même.
    const it3 = (await app.call('items.list', { projectId: ids[0]! }))[2]!;
    for (const date of ['2027-01-11', '2027-01-12']) {
      await app.call('items.setScheduling', { id: it3.id, constraint: { type: 'snlt', date }, deadline: '2027-02-01' });
      await app.call('portfolio.workload', { period: 'week' });
      expect(snapshotItems(app).get(ids[0]!)!.items.find((i) => (i as { id: string }).id === it3.id)).toMatchObject({ constraintType: 'snlt', constraintDate: date, deadline: '2027-02-01' });
    }
  }, 120_000);

  it('éléments gardés par projet : jamais modifiés par les calculs ; après une écriture, résultats identiques au calcul complet', async () => {
    const { app, ids } = await bench();
    const all = async () => ({
      overview: await app.call('portfolio.overview', { today: BENCH_TODAY }),
      week: await app.call('portfolio.workload', { period: 'week' }),
      month: await app.call('portfolio.workload', { period: 'month' }),
      deps: await app.call('portfolio.dependencies', { today: BENCH_TODAY }),
      targets: await app.call('portfolio.targets', { projectId: ids[2]!, query: 'action' }),
      roadmap: await app.call('portfolio.roadmap', { today: BENCH_TODAY }),
    });
    await all();
    expect(snapshotItems(app).size).toBeGreaterThan(0);
    // Gelés : un calcul qui modifierait un élément gardé lèverait (module strict).
    for (const entry of snapshotItems(app).values()) deepFreeze(entry.items);
    const kept = await all();
    forget(app);
    expect(await all()).toEqual(kept);

    // Écritures de natures diverses dans deux projets : seuls ces projets sont relus, et le résultat est celui du calcul complet.
    const [a, b] = await Promise.all([app.call('items.list', { projectId: ids[0]! }), app.call('items.list', { projectId: ids[1]! })]);
    await all();
    const before = new Map([...snapshotItems(app)].map(([id, e]) => [id, e.items]));
    await app.call('items.update', { id: a[0]!.id, rev: a[0]!.rev, title: 'Titre changé' });
    await app.call('items.create', { projectId: ids[1]!, typeKey: a[0]!.typeKey, title: 'Nouvel élément' });
    await app.call('items.delete', { id: b[1]!.id, rev: b[1]!.rev });
    const after = await all();
    for (const [id, items] of snapshotItems(app)) {
      if (id === ids[0] || id === ids[1]) expect(items.items).not.toBe(before.get(id));
      else expect(items.items).toBe(before.get(id));
    }
    forget(app);
    expect(await all()).toEqual(after);
  }, 120_000);

  it('lot annulé : rien de ce qui a été lu pendant le lot ne reste servi', async () => {
    const { app, ids } = await bench();
    const [first] = await app.call('portfolio.targets', { projectId: ids[1]!, limit: 1 });
    const id = first!.itemId;
    const before = await app.call('portfolio.targets', { projectId: ids[1]! });
    const workloadBefore = await app.call('portfolio.workload', { period: 'week' });
    const lot = (await app.invoke('batch.begin', {})) as { ok: true; data: { id: string } };
    const rev = (await app.call('items.get', { id })).rev;
    expect(await app.invoke('items.update', { id, rev, title: 'Fantome' }, { batch: lot.data.id })).toMatchObject({ ok: true });
    const during = (await app.invoke('portfolio.targets', { projectId: ids[1]! }, { batch: lot.data.id })) as { ok: true; data: { title: string }[] };
    expect(during.data.some((t) => t.title === 'Fantome')).toBe(true);
    await app.invoke('portfolio.workload', { period: 'week' }, { batch: lot.data.id });
    await app.invoke('batch.abort', { id: lot.data.id }, { batch: lot.data.id });
    expect((await app.call('items.get', { id })).title).not.toBe('Fantome');
    expect(await app.call('portfolio.targets', { projectId: ids[1]! })).toEqual(before);
    expect(await app.call('portfolio.workload', { period: 'week' })).toEqual(workloadBefore);
  }, 120_000);
});
