/**
 * D-1335, D-1336 contre le vrai serveur (UC-18) : un nouveau taux daté ne change pas le coût du travail déjà fait, ce qui le changerait est dit avant
 * d'être écrit, et l'historique suit une fusion, l'export anonymisé et « Tout ce qui la concerne ». Montants écrits à la main.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NO_VALUED_SOURCE, TIMESHEETS_VALUED_SERVICE, type TimesheetsValuedSource } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const j = (amount: number) => ({ amount, currency: '€', unit: 'j' });
const JANUARY = { from: '2027-01-01', ...j(600) };

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const method = pilotageSimpleMethod();
  await a.call('methods.importDefinition', { definition: method });
  const project = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
  const person = async (name: string) => (await a.call('people.add', { name })).people.find((p) => p.name === name)!.id;
  const claire = await person('Claire');
  const task = await a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Claire', charge: 5, echeance: '2026-12-18' } });
  const note = (day: string, quantity: number, personId = claire) => a.call('timesheets.setFor', { projectId: project.id, personId, entries: [{ itemId: task.id, day, quantity }] });
  const spent = () => {
    const v = a.requireSession().service<TimesheetsValuedSource>(TIMESHEETS_VALUED_SERVICE, () => NO_VALUED_SOURCE).forProject(project.id, { until: '2027-12-31' });
    return (v?.byItem.get(task.id) ?? []).map((x) => [x.date, x.amount]);
  };
  const planned = async () => (await a.call('resources.project', { projectId: project.id })).cost!.total.cost;
  return { a, project, person, claire, task, note, spent, planned };
}

describe('un nouveau taux daté', () => {
  it('laisse le coût du travail déjà fait, et vaut pour la suite', async () => {
    const w = await world();
    await w.a.call('resources.setRate', { personId: w.claire, ...j(500) });
    await w.note('2026-12-14', 2);
    await w.note('2027-01-04', 1);
    expect(await w.planned()).toBe(2500);
    const dated = { personId: w.claire, ...j(500), later: [JANUARY] };
    expect(await w.a.call('resources.rateEffect', dated)).toEqual([{ unit: 'j', currency: '€', quantity: 1, before: 500, after: 600 }]);
    const saved = await w.a.call('resources.setRate', dated);
    expect(saved.entries).toMatchObject([{ ...j(500), later: [JANUARY] }]);
    expect(w.spent()).toEqual([['2026-12-14', 1000], ['2027-01-04', 600]]);
    expect(await w.planned()).toBe(2500);
  });

  it('un taux qui réécrirait le passé est dit avant, sans rien écrire', async () => {
    const w = await world();
    await w.a.call('resources.setRate', { personId: w.claire, ...j(500) });
    await w.note('2026-12-14', 2);
    expect(await w.a.call('resources.rateEffect', { personId: w.claire, ...j(600) })).toEqual([{ unit: 'j', currency: '€', quantity: 2, before: 1000, after: 1200 }]);
    expect(await w.a.call('resources.rateEffect', { personId: w.claire, ...j(500), amount: null })).toEqual([{ unit: 'j', currency: '€', quantity: 2, before: 1000, after: 0 }]);
    expect(await w.a.call('resources.rateEffect', { personId: w.claire, ...j(500) })).toEqual([]);
    expect(w.spent()).toEqual([['2026-12-14', 1000]]);
  });

  it('premier taux d’une personne : rien à recompter ; dates fausses ou en double refusées', async () => {
    const w = await world();
    await w.note('2026-12-14', 2);
    expect(await w.a.call('resources.rateEffect', { personId: w.claire, ...j(500) })).toEqual([]);
    for (const later of [[{ ...JANUARY, from: '2027-02-30' }], [JANUARY, { ...JANUARY, amount: 700 }]]) {
      await expect(w.a.call('resources.setRate', { personId: w.claire, ...j(500), later })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect((await w.a.call('resources.person', { personId: w.claire })).rate.entries).toEqual([]);
  });

  it('même taux et mêmes dates : rien n’est inscrit au Journal ; un changement l’est, sans montant', async () => {
    const w = await world();
    const events = () => w.a.requireSession().db.all<{ data: string; changes: string }>("SELECT data, changes FROM events WHERE entity_kind = 'resource_rate'");
    for (const later of [[JANUARY], [JANUARY], []]) await w.a.call('resources.setRate', { personId: w.claire, ...j(500), later });
    expect(events()).toHaveLength(2);
    expect(JSON.stringify(events())).not.toMatch(/500|600/);
  });

  it('fusion : les changements datés suivent la personne gardée', async () => {
    const w = await world();
    await w.a.call('resources.setRate', { personId: w.claire, ...j(500), later: [JANUARY] });
    const kept = await w.person('Claire Martin');
    await w.a.call('people.merge', { keep: 'Claire Martin', absorb: 'Claire', confirmed: true });
    expect((await w.a.call('resources.person', { personId: kept })).rate.entries).toMatchObject([{ ...j(500), later: [JANUARY] }]);
  });

  it('trop de changements datés : refusé avec une phrase claire, avant toute écriture', async () => {
    const w = await world();
    const many = (n: number, unit = 'j') => Array.from({ length: n }, (_, i) => ({ from: `${2001 + i}-01-01`, amount: 500 + i, currency: '€', unit: i % 2 ? unit : 'j' }));
    await w.a.call('resources.setRate', { personId: w.claire, ...j(400), later: many(24) });
    for (const later of [many(25), many(100), many(24, 'é'.repeat(20))]) {
      await expect(w.a.call('resources.setRate', { personId: w.claire, ...j(400), later })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('trop de changements datés') as string });
    }
    expect((await w.a.call('resources.person', { personId: w.claire })).rate.entries[0]!.later).toHaveLength(24);
  });

  it('valeur acquise d’une tâche à cheval sur deux taux : fait comme prévu, elle ne montre ni avance ni économie', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const method = pilotageSimpleMethod();
    const workload = (method.modules!.finance as { workload: { period: string } }).workload;
    workload.period = 'month';
    await a.call('methods.importDefinition', { definition: method });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} })).id;
    const personId = (await a.call('people.add', { name: 'Claire' })).people[0]!.id;
    const item = await a.call('items.create', { projectId, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Claire', charge: 9, debut: '2026-12-14', echeance: '2026-12-25' } });
    await a.call('resources.setRate', { personId, ...j(500), later: [{ from: '2026-12-21', ...j(1000) }] });
    for (const day of ['14', '15', '16', '17', '18']) await a.call('timesheets.setFor', { projectId, personId, entries: [{ itemId: item.id, day: `2026-12-${day}`, quantity: 1 }] });
    const at = (asOf: string, referenceId?: null) => a.call('finance.earnedValue', { projectId, asOf, ...(referenceId === null ? { referenceId } : {}) });
    // Budget : 5 j × 500 € + 4 j × 1 000 € (le 25/12 est férié).
    expect(await at('2026-12-20')).toMatchObject({ plannedValue: 2500, earnedValue: 2500, actualCost: 2500, cpi: 1, spi: 1, budgetAtCompletion: 6500, estimateAtCompletion: 6500 });
    expect(await at('2026-12-15')).toMatchObject({ plannedValue: 1000 });
    // Une référence aux mêmes dates ne change rien.
    await a.call('baselines.capture', { projectId, label: 'Départ' });
    expect(await at('2026-12-20')).toMatchObject({ plannedValue: 2500, earnedValue: 2500, cpi: 1 });
    expect(await at('2026-12-22', null)).toMatchObject({ plannedValue: 4500 });
    // Fin repoussée au 28/12, 10 j : le travail fait garde son coût, donc pas de fausse économie ; seul le prévu est réparti également sur les dates de la référence.
    await a.call('items.update', { id: item.id, rev: (await a.call('items.get', { id: item.id })).rev, fields: { charge: 10, echeance: '2026-12-28' } });
    expect(await at('2026-12-20')).toMatchObject({ plannedValue: 4166.67, earnedValue: 2500, actualCost: 2500, cpi: 1, budgetAtCompletion: 7500, estimateAtCompletion: 7500 });
  });

  it('« Tout ce qui la concerne » dit chaque taux et sa date', async () => {
    const w = await world();
    await w.a.call('resources.setRate', { personId: w.claire, ...j(500), later: [JANUARY] });
    const all = JSON.stringify(await w.a.call('people.everything', { id: w.claire }));
    expect(all).toContain('600 € par j à partir du 01/01/2027');
  });
});
