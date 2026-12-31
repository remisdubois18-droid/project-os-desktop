/**
 * BAO-4 étape 2 (UC-18) — le reste à faire dans la charge du projet, par le serveur : `finance.workload` compte le reste d'un élément
 * qui a des temps ou un reste réestimé, réparti à partir du jour du serveur inclus (R-a) jusqu'à sa fin ; un élément en retard garde son reste « non
 * planifié » ; le reste suit les parts de BAO-5 ; sans aucun temps, les nombres sont ceux d'avant. En lecture partielle, le recalcul
 * du contrôle d'accès applique la même règle **aux seuls éléments lus** : rien d'un élément non lu (ni son reste, ni sa personne, ni la
 * phrase de son retard) n'entre dans la réponse, et aucun refus n'est inscrit. Prévu par personne d'après les affectations.
 * Le jour du serveur est le vrai jour : les fins sont écrites loin (2031) ou loin derrière (2020).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { WorkloadSummary } from '../../src/core/contracts/api/finance';
import type { SharedWorkload } from '../../src/core/contracts/api/portfolio';
import { periodOf } from '../../src/core/finance';
import { NO_REMAINING_SOURCE, TIMESHEETS_REMAINING_SERVICE, type WorkloadRemainingSource } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const FAR = '2031-03-14';
const PAST = '2020-01-03';
const MON = '2026-11-16';
const TUE = '2026-11-17';
const RULE = 'compte pour son reste à faire. Ce reste (rubrique « Temps ») est réparti à partir du';
const LATE = 'ce reste est compté « non planifié », il n’est reporté sur aucune date.';

let env: TestEnv | undefined;
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
  env = undefined;
});

/** Lundi de la semaine d'un jour (clé de période de la charge). */
const periodOfWeek = (day: string) => periodOf('week', day).key;
const totals = (w: WorkloadSummary) => w.resources.map((r) => [r.resource, r.total, r.unscheduled]);
async function solo() {
  env = testEnv();
  const app: BackendApp = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  await app.call('people.add', { name: 'Claire' });
  const people = (await app.call('people.add', { name: 'Paul' })).people;
  const person = (name: string) => people.find((p) => p.name === name)!.id;
  const action = (title: string, fields: Record<string, string | number>) => app.call('items.create', { projectId: alpha, typeKey: 'action', title, fields });
  const setFor = (name: string, itemId: string, quantity: number | null, day = MON) => app.call('timesheets.setFor', { projectId: alpha, personId: person(name), entries: [{ itemId, day, quantity }] });
  const workload = () => app.call('finance.workload', { projectId: alpha });
  return { app, alpha, person, action, setFor, workload };
}

describe('BAO-4 étape 2 : le reste à faire dans la charge du projet', () => {
  it('10 j prévus, 4 j passés : la charge compte 6 j ; temps retiré : les nombres d’avant reviennent ; la phrase dit la règle', async () => {
    const w = await solo();
    const a = await w.action('Migration', { responsable: 'Claire', charge: 10, echeance: FAR });
    const before = await w.workload();
    expect(totals(before)).toEqual([['Claire', 10, 0]]);
    expect(before.explanations.some((e) => e.includes(RULE))).toBe(true);
    expect(before.explanations.some((e) => e.includes('pas de « reste à faire » calculé'))).toBe(false);
    await w.setFor('Claire', a.id, 4);
    const after = await w.workload();
    expect(totals(after)).toEqual([['Claire', 6, 0]]);
    expect(after.resources[0]!.cells.flatMap((c) => c.contributions)).toEqual([{ itemId: a.id, ref: a.ref, title: 'Migration', load: 6 }]);
    // Sans aucun temps : résultat identique à celui d'avant la saisie.
    await w.setFor('Claire', a.id, 0);
    expect(await w.workload()).toEqual(before);
  });

  it('D-1365 : 80 % achevé, il reste 2 j sur 10 dans la charge du projet et dans la charge partagée ; le tableau « Temps » garde son calcul', async () => {
    const w = await solo();
    const a = await w.action('Migration', { responsable: 'Claire', charge: 10, echeance: FAR });
    await w.app.call('items.setProgress', { id: a.id, percentComplete: 80, actualStart: PAST, actualEnd: null });
    expect(totals(await w.workload())).toEqual([['Claire', 2, 0]]);
    const shared = (await w.app.call('portfolio.workload', {})) as SharedWorkload;
    expect(JSON.stringify(shared)).toContain('10 jours faits à 80 % comptent pour 2');
    const row = (await w.app.call('timesheets.summary', { projectId: w.alpha })).rows[0]!;
    expect(row).toMatchObject({ remaining: 10, variance: 0, progress: { percent: 80, left: 2 } });
  });

  it('reste réestimé : il passe avant le calcul ; réestimation retirée : le calcul revient ; élément sans temps : charge entière', async () => {
    const w = await solo();
    const a = await w.action('Migration', { responsable: 'Claire', charge: 10, echeance: FAR });
    const b = await w.action('Recette', { responsable: 'Paul', charge: 4, echeance: FAR });
    await w.setFor('Claire', a.id, 4);
    await w.app.call('timesheets.setRemaining', { projectId: w.alpha, itemId: a.id, remaining: 9 });
    expect(totals(await w.workload())).toEqual([['Claire', 9, 0], ['Paul', 4, 0]]);
    await w.app.call('timesheets.setRemaining', { projectId: w.alpha, itemId: b.id, remaining: 1.5 });
    expect(totals(await w.workload())).toEqual([['Claire', 9, 0], ['Paul', 1.5, 0]]);
    await w.app.call('timesheets.setRemaining', { projectId: w.alpha, itemId: a.id, remaining: null });
    expect(totals(await w.workload())).toEqual([['Claire', 6, 0], ['Paul', 1.5, 0]]);
  });

  it('élément en retard qui garde un reste : compté « non planifié », dit à l’écran, jamais reporté ; sans temps aussi (relecture m1, D-264 q. 4)', async () => {
    const w = await solo();
    const a = await w.action('En retard', { responsable: 'Claire', charge: 10, debut: '2019-12-30', echeance: PAST });
    // Sans aucun temps : sa charge entière, qui est son reste, est « non planifiée », comme dans la section « À replanifier ».
    const before = await w.workload();
    expect(totals(before)).toEqual([['Claire', 10, 10]]);
    expect(before.periods).toEqual([]);
    expect(before.unscheduled).toEqual([{ itemId: a.id, ref: a.ref, title: 'En retard', load: 10, late: true }]);
    expect(before.explanations.find((e) => e.includes(LATE))).toMatch(/^1 élément garde un reste à faire/);
    await w.setFor('Claire', a.id, 4);
    const after = await w.workload();
    expect(totals(after)).toEqual([['Claire', 6, 6]]);
    expect(after.periods).toEqual([]);
    expect(after.unscheduled).toEqual([{ itemId: a.id, ref: a.ref, title: 'En retard', load: 6, late: true }]);
    expect(after.explanations.filter((e) => e.includes(LATE))).toHaveLength(1);
    expect(after.explanations.find((e) => e.includes(LATE))).toMatch(/^1 élément garde un reste à faire/);
  });

  it('élément affecté à deux personnes (BAO-5) : 10 j, 60 % et 40 %, 4 j passés → 3,6 j et 2,4 j ; le tableau des temps dit le prévu par personne', async () => {
    const w = await solo();
    const a = await w.action('Migration', { responsable: 'Claire', charge: 10, echeance: FAR });
    const b = await w.action('Recette', { responsable: 'Paul', charge: 4, echeance: FAR });
    await w.app.call('resources.assign', { projectId: w.alpha, itemId: a.id, parts: [{ personId: w.person('Claire'), percent: 60 }, { personId: w.person('Paul'), percent: 40 }] });
    await w.setFor('Claire', a.id, 3);
    await w.setFor('Claire', a.id, 1, TUE);
    expect(totals(await w.workload())).toEqual([['Claire', 3.6, 0], ['Paul', 6.4, 0]]);
    const s = await w.app.call('timesheets.summary', { projectId: w.alpha });
    expect(s.rows.find((r) => r.itemId === a.id)!.byPerson).toEqual([
      { personId: w.person('Claire'), name: 'Claire', actual: 4, planned: 6 },
      { personId: w.person('Paul'), name: 'Paul', actual: 0, planned: 4 },
    ]);
    // Sans affectation : tout le prévu à la personne en charge de l'élément.
    expect(s.rows.find((r) => r.itemId === b.id)!.byPerson).toEqual([{ personId: w.person('Paul'), name: 'Paul', actual: 0, planned: 4 }]);
  });

  it('le lecteur des restes rend les restes du projet, et rien quand le module ne le fournit pas', async () => {
    // Relance 7 (n4) : horloge fixée (seule `Date`), jeudi 19 novembre 2026, 23 h 59 du poste — jamais de bascule de minuit entre la lecture du
    // serveur et l'attente. 23 h 59 locales : le jour UTC peut déjà être le lendemain, le jour attendu reste le jour local.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 19, 23, 59, 0) });
    const w = await solo();
    const a = await w.action('Migration', { responsable: 'Claire', charge: 10, echeance: FAR });
    const b = await w.action('Recette', { responsable: 'Paul', charge: 4, echeance: FAR });
    await w.setFor('Claire', a.id, 4);
    await w.setFor('Paul', b.id, 1);
    const source = w.app.requireSession().service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE);
    expect([...source.forProject(w.alpha)!.byItem]).toEqual([[a.id, 6], [b.id, 3]]);
    // Jour **local** du poste (comme les réunions et les rapports), jamais le jour UTC.
    expect(source.forProject(w.alpha)!.asOf).toBe('2026-11-19');
    expect(source.forProject('inconnu')).toBeNull();
    expect(NO_REMAINING_SOURCE.forProject(w.alpha)).toBeNull();
  });
});

describe('BAO-4 relance 6 (R5-D1 b) : la charge partagée du portefeuille suit la règle du retard', () => {
  const PORTFOLIO_LATE = 'est compté « non planifié », comme dans la rubrique « Charge » du projet';
  /** Cellules (période, charge) et charge non planifiée d'une ressource, onglet « Charge » puis portefeuille. */
  const finCells = (w: WorkloadSummary, name: string) => {
    const r = w.resources.find((x) => x.resource === name);
    return { cells: (r?.cells ?? []).map((c) => [c.period, c.load]), unscheduled: r?.unscheduled ?? 0 };
  };
  const sharedCells = (s: SharedWorkload, name: string) => {
    const r = s.groups[0]?.resources.find((x) => x.resource === name);
    return { cells: (r?.cells ?? []).map((c) => [c.period, c.load]), unscheduled: r?.unscheduled ?? 0 };
  };

  it('élément en retard sans aucun temps : « non planifié » au portefeuille comme dans l’onglet « Charge » ; cellule du portefeuille = cellule de l’onglet', async () => {
    // Relance 7 (n4) : horloge fixée (seule `Date`), jeudi 19 novembre 2026, 10 h du poste : le jour de la phrase ne bascule jamais à minuit.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 19, 10, 0, 0) });
    const w = await solo();
    const late = await w.action('En retard', { responsable: 'Claire', charge: 10, debut: '2019-12-30', echeance: PAST });
    await w.action('À venir', { responsable: 'Claire', charge: 2, echeance: FAR });
    const fin = await w.workload();
    const shared = await w.app.call('portfolio.workload', { period: 'week' });
    expect(finCells(fin, 'Claire')).toEqual({ cells: [[periodOfWeek(FAR), 2]], unscheduled: 10 });
    expect(sharedCells(shared, 'Claire')).toEqual(finCells(fin, 'Claire'));
    expect(shared.groups[0]!.unscheduled.map((c) => [c.itemId, c.load])).toEqual([[late.id, 10]]);
    expect(shared.explanations.find((e) => e.includes(PORTFOLIO_LATE))).toContain('avant le 19/11/2026');
    // D15 faite (BAO-5 étape 2, D-267 ; accordé par la coordination, demande D10 de BAO-5) : le portefeuille reprend les restes à faire — la phrase le dit.
    expect(shared.explanations.some((e) => e.includes('un objet qui a des temps passés, un reste à faire réestimé ou un « % achevé » compte pour son reste à faire'))).toBe(true);
  });

});

describe('BAO-4 étape 2 : jour du serveur', () => {
  it('le reste part du jour local du poste (inclus), pas du jour UTC', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const source = app.requireSession().service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE);
    // 20 novembre 2026, 23 h 30 UTC : à Auckland (UTC + 13), le poste est déjà au 21.
    const tz = process.env.TZ;
    process.env.TZ = 'Pacific/Auckland';
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T23:30:00.000Z') });
    try {
      expect(source.forProject(alpha)!.asOf).toBe('2026-11-21');
    } finally {
      vi.useRealTimers();
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});
