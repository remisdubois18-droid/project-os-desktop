/**
 * Mandat D-288, tranche l4-3 (L4.9-g, EXT-C-c, S08) contre le vrai serveur — appliquer un scénario de charge vérifié, puis l'annuler.
 *
 * Jour du serveur fixé au mercredi 9 décembre 2026 (horloge simulée, `Date` seulement) : semaine du 7 au 13, sans jour férié. Situation 08 (données
 * fictives) : Claire, 4 j de capacité partagée, 3 j sur « École Jaurès » et 3 j sur « École Ferry » cette semaine, et 2 j en retard sur Jaurès.
 *
 * L'application (`renderer/features/portfolio/scenario-writes.ts`) reçoit l'appel du serveur de l'espace (`app.call`, le même que celui de l'écran,
 * contrôle d'accès compris) et un `decide` qui lit les droits comme `decisionFor` (sans trace). La concurrence entre deux postes est hors V1
 * (D-289 Q4, D-282) : elle est simulée par une écriture faite entre la nouvelle simulation et l'écriture (`rev` dépassé).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { WorkloadScenarioRequest } from '../../src/core/contracts/api/portfolio';
import {
  applyScenario,
  CHANGED_SINCE_SHOWN,
  D274_REQUIRED,
  NOT_RENDERED,
  projectRefused,
  undoScenario,
  WHY_ASSIGN,
  WHY_ITEMS,
  type ScenarioCall,
  type ScenarioDecide,
} from '../../src/renderer/features/portfolio/scenario-writes';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { setCapacity } from '../helpers/capacite';
import { lotOf } from '../helpers/lot-ecran';

const T0 = new Date(2026, 11, 9, 10, 0, 0);
const TODAY = '2026-12-09';
const W1 = '2026-12-07';
const W2 = '2026-12-14';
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
const denials = (a: BackendApp) => db(a).get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
/** Valeurs des éléments et parts d'affectation (sans les révisions : une annulation remet les valeurs, pas le numéro de révision). */
const values = (a: BackendApp) => JSON.stringify([db(a).all('SELECT id, fields FROM items ORDER BY id'), db(a).all('SELECT item_id, person_id, percent FROM resources_assignments ORDER BY item_id, person_id')]);
const callOf = (a: BackendApp): ScenarioCall => ((method: string, params: unknown) => a.call(method as never, params as never)) as unknown as ScenarioCall;
/** Droit lu sans trace, comme `decisionFor` de l'écran : en mode individuel (seul mode, D-313), « yes ». */
const decideOf =
  (_a: BackendApp): ScenarioDecide =>
  async () => ({ permission: 'yes' });

async function seeded() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const method = pilotageSimpleMethod();
  await a.call('methods.importDefinition', { definition: method });
  const jaures = await a.call('projects.create', { name: 'École Jaurès', methodKey: method.key, fields: {} });
  const ferry = await a.call('projects.create', { name: 'École Ferry', methodKey: method.key, fields: {} });
  for (const name of ['Claire', 'Paul']) await a.call('people.add', { name });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const cablage = await action(jaures.id, 'Câblage', { responsable: 'Claire', charge: 3, debut: W1, echeance: '2026-12-11' });
  const ancien = await action(jaures.id, 'Ancien relevé', { responsable: 'Claire', charge: 2, echeance: '2026-11-27' });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Claire', charge: 3, debut: W1, echeance: '2026-12-11' });
  const recette = await action(ferry.id, 'Recette des baies', { responsable: 'Claire', charge: 1, debut: W2, echeance: '2026-12-15' });
  await a.call('links.create', { projectId: ferry.id, fromId: recette.id, toId: baies.id, kind: 'depends_on' });
  await setCapacity((m, p) => a.call(m as never, p as never) as Promise<unknown>, 'Claire', 4);
  await setCapacity((m, p) => a.call(m as never, p as never) as Promise<unknown>, 'Paul', 4);
  return { a, jaures, ferry, cablage, ancien, baies, recette };
}
type Change = WorkloadScenarioRequest['options'][number]['changes'][number];
const ask = (...options: Change[][]): WorkloadScenarioRequest => ({ resource: 'Claire', unit: 'j', options: options.map((changes) => ({ changes })) });
/**
 * La simulation montrée à l'écran : même appel que la fenêtre. `confirmed` : case D-274 cochée (un report de « Baies » ou de « Câblage », commencés le
 * 7 décembre, repousse une suivante ou la fin du projet : la case est demandée).
 */
async function shown(a: BackendApp, scenario: WorkloadScenarioRequest, index = 0, confirmed = true) {
  const r = (await a.call('portfolio.workload', { period: 'week', scenario })).scenario!;
  return { period: 'week' as const, includeClosed: false, scenario, index, shown: r.options[index]!, confirmed };
}
const fieldsOf = async (a: BackendApp, id: string) => (await a.call('items.get', { id })).fields;
const claireNow = async (a: BackendApp) => (await a.call('portfolio.workload', { period: 'week' })).groups[0]!.resources.find((r) => r.resource === 'Claire')!;

describe('mandat-l4-3 — appliquer un scénario sur le vrai serveur, puis « Annuler »', () => {
  it('application A (report de « Baies ») : les deux éléments de Ferry écrits, la charge partagée relue ; « Annuler » remet tout', async () => {
    const s = await seeded();
    const before = values(s.a);
    const request = ask([{ kind: 'postpone', itemId: s.baies.id, workdays: 5 }], [{ kind: 'reassign', itemId: s.baies.id, to: 'Paul' }]);
    // « Baies » est commencé et son report repousse « Recette des baies » et la fin de Ferry : sans la case D-274, rien n'est écrit.
    const unchecked = await applyScenario(callOf(s.a), decideOf(s.a), await shown(s.a, request, 0, false));
    expect(unchecked).toEqual({ ok: false, text: D274_REQUIRED });
    expect(values(s.a)).toBe(before);
    const r = await applyScenario(callOf(s.a), decideOf(s.a), await shown(s.a, request));
    expect(r.ok, r.text).toBe(true);
    if (!r.ok) return;
    expect(r.text).toBe(`Scénario A appliqué : 2 éléments écrits (École Ferry : ${s.baies.ref}, ${s.recette.ref}). Un seul « Annuler » défait l’ensemble.`);
    expect(await fieldsOf(s.a, s.baies.id)).toMatchObject({ debut: '2026-12-14', echeance: '2026-12-18', responsable: 'Claire' });
    expect(await fieldsOf(s.a, s.recette.id)).toMatchObject({ debut: '2026-12-21', echeance: '2026-12-22' });
    // La charge partagée relue : Claire n'est plus en surcharge cette semaine (3 j sur Jaurès).
    expect((await claireNow(s.a)).current).toMatchObject({ load: 3, capacity: 4, available: 1 });
    const u = await undoScenario(callOf(s.a), r.undo);
    expect(u.kept).toEqual([]);
    expect(u.restored.sort()).toEqual([`${s.baies.ref} (École Ferry)`, `${s.recette.ref} (École Ferry)`].sort());
    expect(values(s.a)).toBe(before);
    expect((await claireNow(s.a)).current).toMatchObject({ load: 6, available: -2 });
  }, 60_000);

  it('EXT-C-c : « Confirmer la reprise » écrit les nouvelles dates de l’élément en retard, seulement à ce moment ; « Annuler » les remet', async () => {
    const s = await seeded();
    const ask1 = await shown(s.a, ask([{ kind: 'catchUp', itemId: s.ancien.id, periods: 1 }]));
    // La simulation seule n'a rien écrit.
    expect(await fieldsOf(s.a, s.ancien.id)).toMatchObject({ echeance: '2026-11-27' });
    const r = await applyScenario(callOf(s.a), decideOf(s.a), ask1);
    expect(r.ok, r.text).toBe(true);
    if (!r.ok) return;
    expect(await fieldsOf(s.a, s.ancien.id)).toMatchObject({ debut: TODAY, echeance: '2026-12-11' });
    const claire = await claireNow(s.a);
    expect(claire.current).toMatchObject({ load: 8, available: -4 });
    expect(claire.late ?? 0).toBe(0);
    await undoScenario(callOf(s.a), r.undo);
    const back = await fieldsOf(s.a, s.ancien.id);
    expect(back.echeance).toBe('2026-11-27');
    expect(back.debut ?? null).toBeNull();
  }, 60_000);

  it('renfort de Paul à 50 % : une part d’affectation écrite par `resources.assign` ; la charge partagée la compte ; « Annuler » la retire', async () => {
    const s = await seeded();
    const before = values(s.a);
    const r = await applyScenario(callOf(s.a), decideOf(s.a), await shown(s.a, ask([{ kind: 'reassign', itemId: s.baies.id, to: 'Paul', percent: 50 }])));
    expect(r.ok, r.text).toBe(true);
    if (!r.ok) return;
    const res = await s.a.call('resources.project', { projectId: s.ferry.id });
    expect(res.items.find((i) => i.itemId === s.baies.id)!.parts.map((p) => [p.name, p.percent])).toEqual([['Paul', 50]]);
    const shared = await s.a.call('portfolio.workload', { period: 'week' });
    const paul = shared.groups[0]!.resources.find((x) => x.resource === 'Paul')!;
    expect(paul.current).toMatchObject({ load: 1.5 });
    expect(shared.groups[0]!.resources.find((x) => x.resource === 'Claire')!.current).toMatchObject({ load: 4.5 });
    const u = await undoScenario(callOf(s.a), r.undo);
    expect(u.restored).toEqual([`${s.baies.ref} (École Ferry)`]);
    expect(values(s.a)).toBe(before);
  }, 60_000);
});

describe('mandat-l4-3 — pannes : rien n’est écrit, ou tout est défait', () => {
  it('simulation relue différente (élément changé depuis la simulation montrée) : rien n’est écrit, la nouvelle simulation est rendue', async () => {
    const s = await seeded();
    const a1 = await shown(s.a, ask([{ kind: 'postpone', itemId: s.baies.id, workdays: 5 }]));
    const cur = await s.a.call('items.get', { id: s.baies.id });
    await s.a.call('items.update', { id: s.baies.id, rev: cur.rev, fields: { echeance: '2026-12-10' } });
    const before = values(s.a);
    const r = await applyScenario(callOf(s.a), decideOf(s.a), a1);
    expect(r).toMatchObject({ ok: false, text: CHANGED_SINCE_SHOWN });
    expect(r.ok === false && r.fresh?.options[0]!.writes[0]!.before).toMatchObject({ echeance: '2026-12-10' });
    expect(values(s.a)).toBe(before);
  }, 60_000);

  it('`rev` dépassé (écrit ailleurs entre la nouvelle simulation et l’écriture) : arrêt sur « Baies », la reprise déjà écrite sur Jaurès est défaite', async () => {
    const s = await seeded();
    const a1 = await shown(s.a, ask([{ kind: 'catchUp', itemId: s.ancien.id, periods: 1 }, { kind: 'postpone', itemId: s.baies.id, workdays: 5 }]));
    let raced = false;
    const racing = (async (method: string, params: { id?: string }) => {
      if (method === 'items.update' && params.id === s.baies.id && !raced) {
        raced = true;
        const cur = await s.a.call('items.get', { id: s.baies.id });
        await s.a.call('items.update', { id: s.baies.id, rev: cur.rev, title: 'Baies (modifié sur un autre poste)', fields: {} });
      }
      return s.a.call(method as never, params as never);
    }) as unknown as ScenarioCall;
    const r = await applyScenario(racing, decideOf(s.a), a1);
    expect(r.ok).toBe(false);
    expect(r.text).toContain(`Arrêt sur ${s.baies.ref} (École Ferry)`);
    expect(r.text).toContain(`Remis comme avant : ${s.ancien.ref} (École Jaurès)`);
    expect(await fieldsOf(s.a, s.ancien.id)).toMatchObject({ echeance: '2026-11-27' });
    expect(await fieldsOf(s.a, s.baies.id)).toMatchObject({ debut: W1, echeance: '2026-12-11' });
  }, 60_000);

  it('à l’écran, un seul lot (DATA-01, D-351) : refus sur les parts ou coupure avant la validation, rien n’est écrit ni défait à la main', async () => {
    const s = await seeded();
    const a1 = await shown(s.a, ask([{ kind: 'postpone', itemId: s.cablage.id, workdays: 1 }, { kind: 'reassign', itemId: s.baies.id, to: 'Paul', percent: 50 }]));
    const before = values(s.a);
    const events = s.a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const refused = await applyScenario(callOf(s.a), decideOf(s.a), a1, await lotOf<ScenarioCall>(s.a, { fail: (m) => m === 'resources.assign' }));
    expect(refused).toEqual({ ok: false, text: `Arrêt sur ${s.baies.ref} (École Ferry) : Refus simulé. Rien n’a été écrit.` });
    const cut = await applyScenario(callOf(s.a), decideOf(s.a), a1, await lotOf<ScenarioCall>(s.a, { cut: true }));
    expect(cut).toEqual({ ok: false, text: 'L’enregistrement n’a pas abouti (Coupure simulée avant la validation) : rien n’a été écrit. Recommencez.' });
    expect(values(s.a)).toBe(before);
    expect(s.a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(events);
    // Le même scénario dans un lot qui aboutit : tout est écrit.
    const done = await applyScenario(callOf(s.a), decideOf(s.a), a1, await lotOf<ScenarioCall>(s.a));
    expect(done.ok, done.text).toBe(true);
    expect(values(s.a)).not.toBe(before);
  }, 60_000);

  it('échec partiel sur les parts (Paul retiré de la liste au moment d’écrire) : le report déjà écrit sur Jaurès est défait, élément par élément', async () => {
    const s = await seeded();
    const a1 = await shown(s.a, ask([{ kind: 'postpone', itemId: s.cablage.id, workdays: 1 }, { kind: 'reassign', itemId: s.baies.id, to: 'Paul', percent: 50 }]));
    const before = values(s.a);
    const cutting = (async (method: string, params: unknown) => {
      if (method === 'resources.assign') {
        const paul = (await s.a.call('people.list')).people.find((p) => p.name === 'Paul')!;
        await s.a.call('people.remove', { id: paul.id });
      }
      return s.a.call(method as never, params as never);
    }) as unknown as ScenarioCall;
    const r = await applyScenario(cutting, decideOf(s.a), a1);
    expect(r.ok).toBe(false);
    expect(r.text).toContain(`Arrêt sur ${s.baies.ref} (École Ferry)`);
    expect(r.text).toContain(`Remis comme avant : ${s.cablage.ref} (École Jaurès)`);
    expect(r.ok === false && r.undone?.kept).toEqual([]);
    // Les éléments et les parts sont ceux d'avant (Paul retiré de la liste n'avait aucune part).
    expect(values(s.a)).toBe(before);
  }, 60_000);
});


