/**
 * CAL-g (D-132 (2), D-136 Q1, Q2 (1), Q3 (1), Q6 (a), D-170) — le **serveur** décide : `finance.workload` et `portfolio.workload` lisent eux-mêmes les
 * jours de travail (`workcal/read.ts`) ; l'écran ne compte rien et un calendrier qu'il enverrait est refusé par le contrat strict. Les jours de l'équipe sont
 * posés par `workcal.setTeam` **sans date** (rythme de base) ; aucune assertion ne dépend d'une date « à partir du ». Dates écrites en dur.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let alpha: string;
let beta: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'exemple.phases_pilotage' })).id;
});
afterEach(() => vi.useRealTimers()); // R5-D1 (a), BAO-4 relance 6 : horloge rendue après chaque essai.
afterEach(() => env.cleanup());

const action = (projectId: string, title: string, fields: Record<string, string | number>) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const span = (from: string, to: string = from) => ({ from, to, part: 'day' as const });
const team = (over: Record<string, unknown> = {}) => app.call('workcal.setTeam', { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], ...over } as never);
const away = (name: string, off: { from: string; to: string; part: 'day' }[]) => app.call('workcal.setPerson', { account: null, name, rhythms: [], off, worked: [] });
const fin = async (projectId: string, resource: string) => (await app.call('finance.workload', { projectId })).resources.find((r) => r.resource === resource)!;
const shared = async (resource: string, period: 'week' | 'month' = 'week') => (await app.call('portfolio.workload', { period })).groups[0]!.resources.find((r) => r.resource === resource)!;

describe('CAL-g : la charge se répartit en jours de travail, lus par le serveur', () => {
  it('10 j du vendredi 7 au lundi 10 août 2026 : 5 et 5 dans l’onglet « Charge » et dans le portefeuille, avec l’équipe lundi-vendredi posée sans date', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 3 août 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 7, 3, 10, 0, 0) });
    await team();
    await action(alpha, 'Migration', { responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' });
    expect((await fin(alpha, 'Claire')).cells.map((c) => [c.period, c.load])).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
    expect((await shared('Claire')).cells.map((c) => [c.period, c.load])).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
    expect((await fin(alpha, 'Claire')).days).toEqual({ origin: 'team', person: null });
  });

  it('rien de réglé : jours de départ (lundi à vendredi) ; le rythme de l’équipe (lundi à jeudi) change la répartition, sans date', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 3 août 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 7, 3, 10, 0, 0) });
    await action(alpha, 'Migration', { responsable: 'Claire', charge: 12, debut: '2026-08-06', echeance: '2026-08-10' });
    const before = await fin(alpha, 'Claire');
    expect(before.cells.map((c) => c.load)).toEqual([8, 4]);
    expect(before.days).toEqual({ origin: 'default', person: null });
    await team({ rhythm: { weeks: [[1, 2, 3, 4].map((day) => ({ day, part: 'day' as const }))], anchor: null } });
    // jeudi 6 (1) | lundi 10 (1) : 6 et 6.
    expect((await fin(alpha, 'Claire')).cells.map((c) => c.load)).toEqual([6, 6]);
  });

  it('une absence notée par workcal.setPerson : la capacité de la semaine est réduite (3 sur 5), dans l’onglet « Charge » et dans le portefeuille ; la ligne dit les jours de la personne', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 3 août 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 7, 3, 10, 0, 0) });
    await action(alpha, 'Recette', { responsable: 'Claire', charge: 2, echeance: '2026-08-12' });
    await app.call('finance.setCapacity', { projectId: alpha, resource: 'Claire', capacity: 5 });
    await app.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
    expect((await fin(alpha, 'Claire')).cells[0]!.capacity).toBeUndefined();
    await away('Claire', [span('2026-08-13', '2026-08-14')]);
    const f = await fin(alpha, 'Claire');
    expect(f.cells[0]).toMatchObject({ period: '2026-08-10', load: 2, capacity: 3 });
    expect(f.capacity).toBe(5);
    expect(f.days).toEqual({ origin: 'person', person: 'Claire' });
    const s = await shared('Claire');
    expect(s.cells[0]).toMatchObject({ period: '2026-08-10', load: 2, capacity: 3 });
    expect(s.capacity).toBe(5);
    expect(s.days).toEqual({ origin: 'person', person: 'Claire' });
    // La surcharge se juge sur la capacité de la période : 4 j sur 3.
    await action(alpha, 'Installation', { responsable: 'Claire', charge: 2, echeance: '2026-08-11' });
    const over = await app.call('finance.workload', { projectId: alpha });
    expect(over.alerts.map((a) => a.message)).toEqual([expect.stringContaining('capacité de la période de 3 j')]);
    expect(over.alerts[0]!.message).toContain('5 j saisis');
    expect((await app.call('portfolio.workload', { period: 'week' })).alerts).toHaveLength(1);
  });

  it('la ressource partagée entre deux projets garde ses jours : mêmes cellules dans chaque projet, cellule du portefeuille = somme des cellules affichées', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 3 août 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 7, 3, 10, 0, 0) });
    await away('Claire', [span('2026-08-10')]);
    await action(alpha, 'Alpha', { responsable: 'Claire', charge: 3, debut: '2026-08-07', echeance: '2026-08-12' });
    await action(beta, 'Beta', { responsable: 'Claire', charge: 3, debut: '2026-08-07', echeance: '2026-08-12' });
    // vendredi 7 (1), mardi 11 (1), mercredi 12 (1) : 1 et 2 par projet.
    const a = await fin(alpha, 'Claire');
    const b = await fin(beta, 'Claire');
    expect(a.cells.map((c) => c.load)).toEqual([1, 2]);
    expect(b.cells.map((c) => c.load)).toEqual([1, 2]);
    expect((await shared('Claire')).cells.map((c) => c.load)).toEqual([2, 4]);
  });

  it('un calendrier (ou des jours) envoyé par l’écran est refusé par le contrat strict, rien ne change', async () => {
    const forged = { closed: [{ from: '2026-08-10', to: '2026-08-14', part: 'day' }], rhythm: null, weekdays: [1, 2, 3, 4, 5, 6, 7] };
    for (const extra of [{ calendar: forged }, { team: forged }, { workcal: forged }, { days: forged }]) {
      await expect((app.call as (m: string, p: unknown) => Promise<unknown>)('finance.workload', { projectId: alpha, ...extra }), JSON.stringify(Object.keys(extra))).rejects.toMatchObject({ code: 'VALIDATION' });
      await expect((app.call as (m: string, p: unknown) => Promise<unknown>)('portfolio.workload', { period: 'week', ...extra }), JSON.stringify(Object.keys(extra))).rejects.toMatchObject({ code: 'VALIDATION' });
    }
  });

  it('lire n’écrit rien : les capacités saisies et le tableau des capacités sont inchangés après plusieurs lectures', async () => {
    await action(alpha, 'Recette', { responsable: 'Claire', charge: 2, echeance: '2026-08-12' });
    await away('Claire', [span('2026-08-13', '2026-08-14')]);
    await app.call('finance.setCapacity', { projectId: alpha, resource: 'Claire', capacity: 5 });
    await app.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
    const snapshot = async () => ({ f: await app.call('finance.capacities', { projectId: alpha }), p: await app.call('portfolio.capacities', {}) });
    const before = await snapshot();
    await app.call('finance.workload', { projectId: alpha });
    await app.call('portfolio.workload', { period: 'week' });
    await app.call('portfolio.workload', { period: 'month' });
    expect(await snapshot()).toEqual(before);
  });

  it('Alsace-Moselle cochée après coup (comportement retenu, figé) : le vendredi saint 3 avril 2026 réduit la capacité de la semaine du 30 mars, déjà passée', async () => {
    // R5-D1 (a), BAO-4 relance 6 puis relance 7 (n3) : horloge fixée (seule `Date`), lundi 6 avril 2026, 10 h du poste — la semaine du 30 mars
    // est entièrement passée, comme le dit le titre. Sous la règle du retard (D-264, question 4), un élément sans temps dont la fin est passée
    // est « non planifié » et ne donne aucune cellule : l'élément court donc du 30 mars au 10 avril (fin à venir, il garde sa répartition et sa
    // cellule de la semaine du 30 mars). Attentes inchangées.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 3, 6, 10, 0, 0) });
    await action(alpha, 'Passé', { responsable: 'Dan', charge: 1, debut: '2026-03-30', echeance: '2026-04-10' });
    await app.call('finance.setCapacity', { projectId: alpha, resource: 'Dan', capacity: 5 });
    expect((await fin(alpha, 'Dan')).cells[0]!.capacity).toBeUndefined();
    await team({ alsaceMoselle: true });
    expect((await fin(alpha, 'Dan')).cells[0]).toMatchObject({ period: '2026-03-30', capacity: 4 });
    // Décochée : la capacité revient (la case n’est pas datée).
    await team({ alsaceMoselle: false });
    expect((await fin(alpha, 'Dan')).cells[0]!.capacity).toBeUndefined();
  });

  it('une fermeture notée sur une date passée change la charge et la capacité de cette période (correction du passé, limite écrite)', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), vendredi 13 mars 2026, jour de la fin de l’élément : la fermeture du 9 au 12 mars est passée, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 2, 13, 10, 0, 0) });
    await action(alpha, 'Passé', { responsable: 'Dan', charge: 10, debut: '2026-03-02', echeance: '2026-03-13' });
    await app.call('finance.setCapacity', { projectId: alpha, resource: 'Dan', capacity: 5 });
    expect((await fin(alpha, 'Dan')).cells.map((c) => c.load)).toEqual([5, 5]);
    await team({ closed: [span('2026-03-09', '2026-03-13')] });
    const w = await fin(alpha, 'Dan');
    expect(w.cells.map((c) => [c.load, c.capacity])).toEqual([[10, undefined], [0, 0]]);
  });

  it('un élément sans aucun jour de travail est réparti en jours du calendrier, une phrase le dit ; aucune erreur', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 3 août 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 7, 3, 10, 0, 0) });
    await team({ closed: [span('2026-08-07', '2026-08-10')] });
    await action(alpha, 'Fermé', { responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' });
    const w = await app.call('finance.workload', { projectId: alpha });
    expect(w.resources[0]!.cells.map((c) => c.load)).toEqual([7.5, 2.5]);
    expect(w.explanations.join(' ')).toContain('1 élément n’a aucun jour de travail entre son début et sa fin');
    const p = await app.call('portfolio.workload', { period: 'week' });
    expect(p.explanations.join(' ')).toContain('1 élément n’a aucun jour de travail entre son début et sa fin');
  });

  it('les explications ne parlent plus de jours calendaires', async () => {
    await action(alpha, 'Migration', { responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' });
    expect((await app.call('finance.workload', { projectId: alpha })).explanations.join(' ')).not.toContain('jours calendaires');
    expect((await app.call('portfolio.workload', { period: 'week' })).explanations.join(' ')).not.toContain('jours calendaires');
  });
});
