/**
 * Mandat D-288, tranche l4-4b (situation 10 ; S10-b, reste de l4-4) contre le vrai serveur — charge de chaque personne après un glissement, en
 * lecture seule.
 *
 * Le vrai code de l'écran (`slip-load.ts`, lectures `screenSlipReads` : droits lus sans trace par `callIfAllowed`) est branché sur l'application par
 * un pont d'essai (`window.projectOs`), comme `mandat-l4-4-glissement.test.ts`. La charge après glissement est lue par `portfolio.workload` avec un
 * scénario `slip` (une demande par unité), calculée par le service du portefeuille sur les seuls éléments lus. Jour du serveur fixé au mercredi
 * 8 octobre 2031 (horloge simulée, `Date` seulement).
 *
 * Données fictives : « Réseau » tire la « Fibre » (13 au 17 octobre 2031, Marc, 5 j) ; à « École Ferry », les « Baies » (20 au 24, Claire, 5 j) en
 * dépendent ; à « École Jaurès », le « Câblage » (27 au 30, Claire, 4 j), sans lien. Claire : 5 j de capacité partagée par semaine.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { WorkloadScenarioRequest, WorkloadScenarioResult } from '../../src/core/contracts/api/portfolio';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { SHIFT_MAX } from '../../src/core/domain/successor-shift';
import type { SlipResult } from '../../src/core/portfolio/dependency-slip';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => current!.invoke(method, params, options as never),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = { load: '../../src/renderer/features/portfolio/slip-load', client: '../../src/renderer/api/client' };
type Reads = Record<'project' | 'items' | 'links' | 'team' | 'people' | 'workload' | 'workloadAfter', (...a: never[]) => Promise<unknown>>;
type After = { unit: string; resource: string; state: 'ok' | 'hidden' | 'failed'; result?: WorkloadScenarioResult };
type Outcome = { kind: 'failed' } | { kind: 'ok'; result: SlipResult; load: { resource: string; text: string }[] | null; after: After[] | null; projectsRead: number };
let screenSlipReads: (today: string) => Reads;
let loadDependencySlip: (reads: Reads, a: { projectId: string; itemId: string; workdays: number }) => Promise<Outcome>;
let resetExpectedAccount: () => void;
beforeAll(async () => {
  ({ screenSlipReads, loadDependencySlip } = (await import(RUNTIME.load)) as never);
  ({ resetExpectedAccount } = (await import(RUNTIME.client)) as never);
});

const T0 = new Date(2031, 9, 8, 10, 0, 0);
const TODAY = '2031-10-08';
const W20 = '2031-10-20';
const W27 = '2031-10-27';
let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
});
afterEach(() => {
  current = null;
  env?.cleanup();
  env = undefined;
  vi.useRealTimers();
});

const db = (a: BackendApp) => a.requireSession().db;
const events = (a: BackendApp) => db(a).get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
/** Empreinte des données : éléments (valeurs, révisions), liens, capacités. */
const fingerprint = (a: BackendApp) =>
  JSON.stringify([
    db(a).all('SELECT id, fields, state, rev, updated_at, deleted_at FROM items ORDER BY id'),
    db(a).all('SELECT id, from_id, to_id, kind FROM links ORDER BY id'),
    db(a).all('SELECT * FROM portfolio_capacities ORDER BY resource'),
  ]);

async function seeded() {
  env = testEnv();
  const a = env.makeApp();
  current = a;
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const method = pilotageSimpleMethod();
  await a.call('methods.importDefinition', { definition: method });
  const create = (name: string) => a.call('projects.create', { name, methodKey: method.key, fields: {} });
  const reseau = await create('Réseau');
  const ferry = await create('École Ferry');
  const jaures = await create('École Jaurès');
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const fibre = await action(reseau.id, 'Fibre', { responsable: 'Marc', charge: 5, debut: '2031-10-13', echeance: '2031-10-17' });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Claire', charge: 5, debut: '2031-10-20', echeance: '2031-10-24' });
  const cablage = await action(jaures.id, 'Câblage', { responsable: 'Claire', charge: 4, debut: '2031-10-27', echeance: '2031-10-30' });
  await a.call('links.create', { projectId: ferry.id, fromId: baies.id, toId: fibre.id, kind: 'depends_on' });
  await a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
  return { a, reseau, ferry, jaures, fibre, baies, cablage };
}
type Seed = Awaited<ReturnType<typeof seeded>>;

const simulate = async (s: Seed, reads: Reads = screenSlipReads(TODAY), workdays = 2) => loadDependencySlip(reads, { projectId: s.reseau.id, itemId: s.fibre.id, workdays });
const okOf = (o: Outcome) => {
  if (o.kind !== 'ok' || o.result.status !== 'ok') throw new Error(`simulation attendue : ${JSON.stringify(o)}`);
  return { ...o, result: o.result };
};
const loadsOf = (r: WorkloadScenarioResult, who: string, period: string) => r.persons.find((p) => p.resource === who)?.periods.find((p) => p.period === period);

describe('mandat-l4-4b — charge après glissement sur le serveur, en lecture seule', () => {
  it('Claire passe de 4 j à 6 j la semaine du 27/10 (surcharge) ; Marc avant et après ; lecture pure : base et Journal identiques, aucun événement', async () => {
    const s = await seeded();
    const print = fingerprint(s.a);
    const before = events(s.a);
    const plain = await s.a.call('portfolio.workload', { period: 'week' });
    const o = okOf(await simulate(s));
    expect(o.after).toHaveLength(1);
    const after = o.after![0]!;
    expect(after).toMatchObject({ unit: 'j', resource: 'Claire', state: 'ok' });
    const r = after.result!;
    expect(r.persons.map((p) => p.resource)).toEqual(['Claire', 'Marc']);
    expect(loadsOf(r, 'Claire', W20)).toMatchObject({ loads: [5, 3], overloads: [false, false], capacity: 5 });
    expect(loadsOf(r, 'Claire', W27)).toMatchObject({ loads: [4, 6], overloads: [false, true], capacity: 5 });
    expect(r.persons[0]!.figures[1]!.current).toMatchObject({ load: 0, capacity: 5, available: 5 });
    expect(r.options[0]!.writes).toEqual([]);
    // Rien n'est écrit : éléments, liens, capacités, Journal ; la charge partagée est celle d'avant.
    expect(fingerprint(s.a)).toBe(print);
    expect(events(s.a)).toBe(before);
    expect(await s.a.call('portfolio.workload', { period: 'week' })).toEqual(plain);
  }, 60_000);

  it(`bornes : ${SHIFT_MAX + 2} déplacements refusés par le contrat, ${SHIFT_MAX + 1} acceptés ; rien n’est écrit`, async () => {
    const s = await seeded();
    const print = fingerprint(s.a);
    const ask = (n: number): WorkloadScenarioRequest => ({
      resource: 'Claire',
      unit: 'j',
      options: [{ changes: [{ kind: 'slip', moves: Array.from({ length: n }, (_, k) => ({ itemId: k === 0 ? s.baies.id : `inconnu-${k}`, start: '2031-10-22', end: '2031-10-28' })) }] }],
    });
    // Relance 1 (N5) : refus de validation, avec le message de la borne (et non un échec quelconque).
    const refusal = await s.a.call('portfolio.workload', { period: 'week', scenario: ask(SHIFT_MAX + 2) }).then(
      () => null,
      (e: { code?: string; message?: string; details?: unknown }) => e,
    );
    expect(refusal).toMatchObject({ code: 'VALIDATION' });
    expect(JSON.stringify([refusal!.message, refusal!.details])).toContain(`Au plus ${SHIFT_MAX + 1} éléments déplacés.`);
    const w = await s.a.call('portfolio.workload', { period: 'week', scenario: ask(SHIFT_MAX + 1) });
    expect(w.scenario!.options[0]!.applied.map((x) => x.text)).toEqual(['Glissement simulé aux dates du plan : 1 élément déplacé.']);
    expect(JSON.stringify(w)).not.toContain('inconnu-');
    expect(fingerprint(s.a)).toBe(print);
  }, 60_000);

  it('panne : `portfolio.workload` en échec pendant la lecture de la charge après glissement → dit « échec », le reste de la simulation est rendu', async () => {
    const s = await seeded();
    const reads = screenSlipReads(TODAY);
    const failing = { ...reads, workloadAfter: async () => Promise.reject(new Error('base verrouillée')) } as Reads;
    const o = okOf(await simulate(s, failing));
    expect(o.after).toEqual([{ unit: 'j', resource: 'Claire', state: 'failed' }]);
    expect(o.result.summary).toContain('Fibre glissé de 2 jours de travail');
  }, 60_000);
});

const WS = { kind: 'workspace' } as const;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readProject = (projectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId } });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });

describe('mandat-l4-4b — accès limité (équipe simulée)', () => {
  async function member(a: BackendApp, name: string, permissions: AccessPermission[]) {
    const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    resetExpectedAccount();
    return acc;
  }

  it('compte qui lit Réseau et Ferry, pas Jaurès : la charge après glissement est calculée sans le Câblage ; ni Jaurès ni Câblage nommés', async () => {
    const s = await seeded();
    await member(s.a, 'Alice Partielle', [group('portfolio'), group('finance'), readProject(s.reseau.id), readProject(s.ferry.id)]);
    const print = fingerprint(s.a);
    const o = okOf(await simulate(s));
    const after = o.after![0]!;
    expect(after.state).toBe('ok');
    expect(loadsOf(after.result!, 'Claire', W27)!.loads).toEqual([0, 2]);
    const text = JSON.stringify(o);
    for (const hidden of ['Jaurès', 'Câblage', s.cablage.id, s.jaures.id]) expect(text, hidden).not.toContain(hidden);
    expect(fingerprint(s.a)).toBe(print);
  }, 60_000);

  it('lecteur partiel (ne lit que les « Baies » de Ferry) : aucun scénario rendu (filtre d’accès), la fenêtre le dira ; rien ne fuit, rien n’est écrit', async () => {
    const s = await seeded();
    const ferry = { kind: 'project' as const, projectId: s.ferry.id };
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: ferry });
    await member(s.a, 'Basile Partiel', [group('projects'), group('portfolio'), group('finance'), readProject(s.reseau.id), cap('items.list'), cap('links.list'), object(s.baies.id)]);
    const print = fingerprint(s.a);
    const before = events(s.a);
    const o = okOf(await simulate(s));
    expect(o.after).toEqual([{ unit: 'j', resource: 'Claire', state: 'hidden' }]);
    // Par l'API, la même demande : la réponse n'a pas de scénario.
    const w = await s.a.call('portfolio.workload', {
      period: 'week',
      scenario: { resource: 'Claire', unit: 'j', options: [{ changes: [{ kind: 'slip', moves: [{ itemId: s.cablage.id, start: '2031-10-29', end: '2031-11-03' }] }] }] },
    });
    expect(w.scenario).toBeUndefined();
    // Le compte lit les fiches des projets (groupe « projects ») : la charge partagée, inchangée par cette tranche, nomme Jaurès dans sa liste des
    // projets ; aucun élément non lu n'apparaît, ni dans la fenêtre ni dans la réponse.
    for (const hidden of ['Jaurès', 'Câblage', s.cablage.id]) expect(JSON.stringify(o), hidden).not.toContain(hidden);
    for (const hidden of ['Câblage', s.cablage.id]) expect(JSON.stringify(w), hidden).not.toContain(hidden);
    expect(fingerprint(s.a)).toBe(print);
    expect(events(s.a)).toBe(before);
  }, 60_000);
});
