/** Jalons qui glissent et valeur acquise « au 31 du mois » (D-1053, UC-16, UC-18, UC-19), API réelle, horloge avancée de jour en jour. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { trendRows } from '../../src/core/whatif/trend';
import { ROADMAP_METHOD_KEY, roadmapMethod } from '../fixtures/bao17/methods';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const on = (day: string) => vi.setSystemTime(new Date(`${day}T10:00:00`));
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  on('2026-03-02');
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => {
  vi.useRealTimers();
  env.cleanup();
});

const METHOD: MethodDefinition = (() => {
  const m = structuredClone(pilotageSimpleMethod());
  m.key = 'exemple.bao24_mois';
  m.name = 'Méthode simple — valeur acquise au mois';
  const finance = m.modules!.finance as { budget: { types: { dateField?: string }[] }; workload: { period: string } };
  finance.workload.period = 'month';
  finance.budget.types[0]!.dateField = 'date_commande';
  return m;
})();

it('la valeur acquise au 31 mars, lue en avril, est celle qui se lisait le 31 mars', async () => {
  await app.call('methods.importDefinition', { definition: METHOD });
  const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} })).id;
  const claire = (await app.call('people.add', { name: 'Claire' })).people.find((p) => p.name === 'Claire')!;
  await app.call('resources.setRate', { personId: claire.id, amount: 500, currency: '€', unit: 'j' });
  const add = (title: string, debut: string, echeance: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { responsable: 'Claire', charge: 4, debut, echeance } });
  const time = (itemId: string, day: string, quantity: number) => app.call('timesheets.setFor', { projectId, personId: claire.id, entries: [{ itemId, day, quantity }] });
  const to = async (id: string, state: string) => app.call('items.transition', { id, rev: (await app.call('items.get', { id })).rev, to: state });
  const t1 = await add('Migration', '2026-03-02', '2026-04-10');
  const t2 = await add('Recette', '2026-03-02', '2026-03-31');
  const t3 = await add('Reprise', '2026-03-02', '2026-04-10');
  on('2026-03-10');
  await time(t1.id, '2026-03-10', 1);
  await app.call('timesheets.setRemaining', { projectId, itemId: t1.id, remaining: 9 });
  await time(t3.id, '2026-03-11', 1);
  await to(t2.id, 'terminee');

  on('2026-03-31');
  const figures = async (asOf?: string) => {
    const s = await app.call('finance.earnedValue', { projectId, ...(asOf ? { asOf } : {}) });
    return { status: s.status, planned: s.plannedValue, earned: s.earnedValue, actual: s.actualCost };
  };
  const live = await figures();
  // 1 j sur 10 de T1, T2 entière, 1 j sur 4 de T3 : 200 + 2 000 + 500.
  expect(live).toMatchObject({ status: 'shown', earned: 2700, actual: 1000 });

  on('2026-04-20');
  await app.call('timesheets.setRemaining', { projectId, itemId: t1.id, remaining: null });
  await time(t1.id, '2026-04-08', 3);
  await to(t1.id, 'terminee');
  await time(t3.id, '2026-04-09', 2);
  await app.call('timesheets.setRemaining', { projectId, itemId: t3.id, remaining: 0.5 });
  expect(await figures('2026-03-31')).toEqual(live);
  expect((await figures()).earned).toBeGreaterThan(live.earned!);
  const text = JSON.stringify((await app.call('finance.earnedValue', { projectId, asOf: '2026-03-31' })).explanations);
  expect(text).toContain('relus dans le Journal');

  // Une tâche saisie en avril, déjà finie : son passé n'est pas connu, et c'est dit ; sa fin réelle, une fois saisie, le donne.
  const t4 = await add('Oubliée', '2026-03-02', '2026-03-20');
  await to(t4.id, 'terminee');
  expect((await figures('2026-03-31')).earned).toBe(4700);
  expect(JSON.stringify((await app.call('finance.earnedValue', { projectId, asOf: '2026-03-31' })).explanations)).toContain('Un élément saisi dans l’application après cette date');
});

it('chaque jalon et la fin du planning, d’une référence à l’autre, puis aujourd’hui', async () => {
  await app.call('methods.importDefinition', { definition: roadmapMethod() });
  const projectId = (await app.call('projects.create', { name: 'Travaux', methodKey: ROADMAP_METHOD_KEY })).id;
  const def = (await app.call('projects.get', { id: projectId })).method.definition;
  const mk = (typeKey: string, title: string, fields: Record<string, string>) => app.call('items.create', { projectId, typeKey, title, fields });
  const j = await mk('jalon', 'Réception', { date_jalon: '2026-06-01' });
  const held = await mk('jalon', 'Ouverture', { date_jalon: '2026-05-04' });
  const a = await mk('action', 'Travaux', { debut: '2026-04-01', echeance: '2026-06-30' });
  const first = await app.call('baselines.capture', { projectId, label: 'Départ' });
  const j2 = await app.call('items.update', { id: j.id, rev: j.rev, fields: { date_jalon: '2026-06-11' } });
  const second = await app.call('baselines.capture', { projectId, label: 'Mars' });
  await app.call('items.update', { id: j.id, rev: j2.rev, fields: { date_jalon: '2026-06-08' } });
  await app.call('items.update', { id: a.id, rev: a.rev, fields: { echeance: '2026-07-10' } });
  const late = await mk('jalon', 'Ajouté', { date_jalon: '2026-06-02' });
  await app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd: '2026-04-15', previousPlannedEnd: null });
  const cmp = await Promise.all([first, second].map((b) => app.call('baselines.compare', { projectId, baselineId: b.id })));
  const rows = trendRows(def, cmp, await app.call('items.list', { projectId }));
  const of = (key: string) => rows.find((r) => r.key === key)!;
  expect(rows[0]!.key).toBe('end');
  expect(of('end')).toMatchObject({ dates: ['2026-06-30', '2026-06-30', '2026-07-10'], slips: [0, 0, 10] });
  expect(of(j.id)).toMatchObject({ itemId: j.id, dates: ['2026-06-01', '2026-06-11', '2026-06-08'], slips: [0, 10, 7] });
  expect(of(held.id).slips).toEqual([0, 0, 0]);
  expect(of(late.id)).toMatchObject({ dates: [null, null, '2026-06-02'], slips: [null, null, 0] });
  expect(of('phase:cadrage').dates).toEqual([null, null, '2026-04-15']);
});
