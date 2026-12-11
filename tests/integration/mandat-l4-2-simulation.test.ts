/**
 * Mandat D-288, tranche l4-2 (L4.9-b, L4.9-c, L4.9-d, L4.9-f, EXT-C-b) contre le vrai serveur — simulation d'un arbitrage de charge entre projets.
 *
 * Jour du serveur fixé au mercredi 9 décembre 2026 (horloge simulée, `Date` seulement) : semaine du 7 au 13, sans jour férié. Situation 08 (données
 * fictives) : Claire, 4 j de capacité partagée, 3 j sur « École Jaurès » et 3 j sur « École Ferry » cette semaine (6 j, surcharge 2 j) et 2 j en retard.
 *
 * La simulation est calculée par le service du portefeuille (`PortfolioService.workload`, paramètre `scenario`) sur les mêmes entrées que la charge
 * partagée : seuls projets vus, seuls éléments lus (filtre du service, `seenProjects`). Les essais appellent ce service dans la session de l'espace,
 * avec le compte choisi ; le passage de `scenario` par l'appel `portfolio.workload` demande une ligne de `src/backend/modules/portfolio/index.ts`
 * (passage décrit à la coordination). L'appel par l'API est essayé ici pour ce qui ne dépend pas de ce passage : la demande est acceptée par le
 * contrat, la charge rendue est inchangée et rien n'est écrit.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PortfolioService } from '../../src/backend/modules/portfolio/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { WorkloadScenarioRequest } from '../../src/core/contracts/api/portfolio';
import { SCENARIO_UNKNOWN_ITEM } from '../../src/core/portfolio/workload-scenario';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const T0 = new Date(2026, 11, 9, 10, 0, 0);
const TODAY = '2026-12-09';
const W1 = '2026-12-07';
const W2 = '2026-12-14';
const WS = { kind: 'workspace' } as const;
let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
});
afterEach(() => {
  env?.cleanup();
  env = undefined;
  vi.useRealTimers();
});

const db = (a: BackendApp) => a.requireSession().db;
const events = (a: BackendApp) => db(a).get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
/** Empreinte des données des projets : éléments (valeurs, révisions), liens, capacités. */
const fingerprint = (a: BackendApp) =>
  JSON.stringify([
    db(a).all('SELECT id, fields, state, rev, updated_at FROM items ORDER BY id'),
    db(a).all('SELECT id, from_id, to_id FROM links ORDER BY id'),
    db(a).all('SELECT * FROM portfolio_capacities ORDER BY resource'),
  ]);
/** Le service du portefeuille de la session (celui que sert `portfolio.workload`), compte choisi compris. */
const portfolio = (a: BackendApp) => a.requireSession().service('portfolio', (s) => new PortfolioService(s, null));

async function seeded() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const method = pilotageSimpleMethod();
  await a.call('methods.importDefinition', { definition: method });
  const jaures = await a.call('projects.create', { name: 'École Jaurès', methodKey: method.key, fields: {} });
  const ferry = await a.call('projects.create', { name: 'École Ferry', methodKey: method.key, fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const cablage = await action(jaures.id, 'Câblage', { responsable: 'Claire', charge: 3, debut: W1, echeance: '2026-12-11' });
  const ancien = await action(jaures.id, 'Ancien relevé', { responsable: 'Claire', charge: 2, echeance: '2026-11-27' });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Claire', charge: 3, debut: W1, echeance: '2026-12-11' });
  const recette = await action(ferry.id, 'Recette des baies', { responsable: 'Claire', charge: 1, debut: W2, echeance: '2026-12-15' });
  await a.call('links.create', { projectId: ferry.id, fromId: recette.id, toId: baies.id, kind: 'depends_on' });
  await a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 4 });
  await a.call('portfolio.setCapacity', { resource: 'Paul', unit: 'j', period: 'week', capacity: 4 });
  return { a, jaures, ferry, cablage, ancien, baies, recette };
}
type Change = WorkloadScenarioRequest['options'][number]['changes'][number];
const ask = (...options: Change[][]): WorkloadScenarioRequest => ({ resource: 'Claire', unit: 'j', options: options.map((changes) => ({ changes })) });
const loads = (r: NonNullable<ReturnType<PortfolioService['workload']>['scenario']>, who: string, period: string) =>
  r.persons.find((p) => p.resource === who)?.periods.find((p) => p.period === period)?.loads;

describe('mandat-l4-2 — simulation sur le serveur, en lecture seule', () => {
  it('report (Ferry) et réaffectation (à Paul) comparés à l’état actuel ; aucune écriture, aucun événement', async () => {
    const s = await seeded();
    const print = fingerprint(s.a);
    const before = events(s.a);
    const w = portfolio(s.a).workload('week', false, ask([{ kind: 'postpone', itemId: s.baies.id, workdays: 5 }], [{ kind: 'reassign', itemId: s.baies.id, to: 'Paul' }]));
    const r = w.scenario!;
    // La charge partagée rendue est l'état actuel (inchangé par la simulation).
    expect(w.groups[0]!.resources.find((x) => x.resource === 'Claire')!.current).toMatchObject({ load: 6, capacity: 4, available: -2 });
    expect(loads(r, 'Claire', W1)).toEqual([6, 3, 3]);
    expect(loads(r, 'Paul', W1)).toEqual([0, 0, 3]);
    expect(r.persons[0]!.figures.map((f) => f.late)).toEqual([2, 2, 2]);
    const ferry = r.options[0]!.projects.find((p) => p.projectId === s.ferry.id)!;
    expect([ferry.endBefore, ferry.endAfter]).toEqual(['2026-12-15', '2026-12-22']);
    expect(ferry.moves.map((m) => [m.title, m.role])).toEqual([
      ['Baies', 'lead'],
      ['Recette des baies', 'follower'],
    ]);
    expect(r.options.map((o) => o.alerts)).toEqual([0, 0]);
    expect(r.alerts).toBe(1);
    // L4.9-f : projets, éléments, liens et capacités intacts ; aucun événement au Journal.
    expect(fingerprint(s.a)).toBe(print);
    expect(events(s.a)).toBe(before);
  }, 60_000);

  it('extension C : reprise du retard de Claire cette semaine → la surcharge passe de 2 j à 4 j ; seule la confirmation (tranche suivante) changera les dates', async () => {
    const s = await seeded();
    const print = fingerprint(s.a);
    const r = portfolio(s.a).workload('week', false, ask([{ kind: 'catchUp', itemId: s.ancien.id, periods: 1 }])).scenario!;
    const claire = r.persons[0]!;
    expect(claire.figures[0]!.current).toMatchObject({ load: 6, available: -2 });
    expect(claire.figures[1]!.current).toMatchObject({ load: 8, available: -4 });
    expect(claire.figures[1]!.late).toBe(0);
    expect(r.candidates[0]).toMatchObject({ title: 'Ancien relevé', late: true, load: 2 });
    expect(fingerprint(s.a)).toBe(print);
    // L'élément garde sa date en base.
    expect((await s.a.call('items.get', { id: s.ancien.id })).fields.echeance).toBe('2026-11-27');
  }, 60_000);

  it('panne : élément supprimé entre-temps → refus dit (« introuvable ou non lu »), le reste du scénario est simulé', async () => {
    const s = await seeded();
    const rev = (await s.a.call('items.get', { id: s.cablage.id })).rev;
    await s.a.call('items.delete', { id: s.cablage.id, rev });
    const r = portfolio(s.a).workload('week', false, ask([{ kind: 'postpone', itemId: s.cablage.id, workdays: 2 }, { kind: 'reassign', itemId: s.baies.id, to: 'Paul' }])).scenario!;
    expect(r.options[0]!.refused).toEqual([{ index: 0, text: `Changement 1 non simulé : ${SCENARIO_UNKNOWN_ITEM}.` }]);
    expect(r.options[0]!.applied).toHaveLength(1);
    expect(loads(r, 'Claire', W1)).toEqual([3, 0]);
  }, 60_000);

  it('par l’API : `scenario` est accepté par le contrat ; la charge partagée rendue est celle d’avant et rien n’est écrit', async () => {
    const s = await seeded();
    const print = fingerprint(s.a);
    const plain = await s.a.call('portfolio.workload', { period: 'week' });
    const asked = await s.a.call('portfolio.workload', { period: 'week', scenario: ask([{ kind: 'postpone', itemId: s.baies.id, workdays: 5 }]) });
    const { scenario: _ignored, ...rest } = asked;
    expect(rest).toEqual(plain);
    expect(fingerprint(s.a)).toBe(print);
    // Demande hors bornes : refusée par le contrat (validation), sans rien calculer.
    await expect(s.a.call('portfolio.workload', { period: 'week', scenario: ask([{ kind: 'postpone', itemId: s.baies.id, workdays: 0 }]) })).rejects.toThrow();
    await expect(s.a.call('portfolio.workload', { period: 'week', scenario: ask([], [], []) })).rejects.toThrow();
  }, 60_000);
});

const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const BASE = [group('projects'), group('finance'), group('portfolio')];

describe('mandat-l4-2 — accès limité : la simulation ne porte que sur ce que le compte lit', () => {
  async function member(a: BackendApp, name: string, permissions: AccessPermission[]) {
    const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  }

  it('compte qui ne lit que « Câblage » : ni « Baies », ni le retard, ni Ferry dans la simulation ; un changement sur un élément non lu est refusé comme un inconnu', async () => {
    const s = await seeded();
    await member(s.a, 'Basile Partiel', [...BASE, object(s.cablage.id)]);
    const print = fingerprint(s.a);
    const r = portfolio(s.a).workload(
      'week',
      false,
      ask([
        { kind: 'postpone', itemId: s.baies.id, workdays: 5 },
        { kind: 'catchUp', itemId: s.ancien.id, periods: 1 },
        { kind: 'postpone', itemId: s.cablage.id, workdays: 5 },
      ]),
    ).scenario!;
    expect(r.candidates.map((c) => c.title)).toEqual(['Câblage']);
    expect(r.options[0]!.refused.map((x) => x.text)).toEqual([`Changement 1 non simulé : ${SCENARIO_UNKNOWN_ITEM}.`, `Changement 2 non simulé : ${SCENARIO_UNKNOWN_ITEM}.`]);
    expect(loads(r, 'Claire', W1)).toEqual([3, 0]);
    expect(loads(r, 'Claire', W2)).toEqual([0, 3]);
    expect(r.persons[0]!.figures[0]!.late).toBe(0);
    const text = JSON.stringify(r);
    for (const hidden of ['Baies', 'Recette', 'Ancien', 'Ferry', s.baies.id, s.ancien.id, s.recette.id]) expect(text, hidden).not.toContain(hidden);
    expect(fingerprint(s.a)).toBe(print);
  }, 60_000);

  it('compte qui ne lit que « Ancien relevé » : la reprise du retard est simulée sur ce seul élément, sans la charge prévue qu’il ne lit pas', async () => {
    const s = await seeded();
    await member(s.a, 'Basile Partiel', [...BASE, object(s.ancien.id)]);
    const r = portfolio(s.a).workload('week', false, ask([{ kind: 'catchUp', itemId: s.ancien.id, periods: 1 }])).scenario!;
    expect(r.persons[0]!.figures[0]!.current).toMatchObject({ load: 0, capacity: 4, available: 4 });
    expect(r.persons[0]!.figures[1]!.current).toMatchObject({ load: 2, capacity: 4, available: 2 });
    const text = JSON.stringify(r);
    for (const hidden of ['Câblage', 'Baies', s.cablage.id, s.baies.id]) expect(text, hidden).not.toContain(hidden);
  }, 60_000);

  it('par l’API, un compte partiel ne reçoit aucune simulation non filtrée : la réponse est recalculée par le filtre d’accès (passage 2 : simulation gardée)', async () => {
    const s = await seeded();
    await member(s.a, 'Basile Partiel', [...BASE, object(s.cablage.id)]);
    const w = await s.a.call('portfolio.workload', { period: 'week', scenario: ask([{ kind: 'postpone', itemId: s.baies.id, workdays: 5 }]) });
    // Sans le passage 2, la simulation est retirée par le recalcul du filtre ; avec lui, c'est celle du module, sur les seuls éléments lus.
    if (w.scenario) expect(w.scenario.candidates.map((c) => c.title)).toEqual(['Câblage']);
    const text = JSON.stringify(w);
    for (const hidden of ['Baies', 'Recette', s.baies.id]) expect(text, hidden).not.toContain(hidden);
  }, 60_000);
});
