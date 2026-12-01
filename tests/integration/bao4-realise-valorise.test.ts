/**
 * BAO-4, source S1 du réalisé valorisé (UC-15, UC-18 ; D-274) — source **interne au serveur** `TIMESHEETS_VALUED_SERVICE`, lue plus tard
 * par la valeur acquise (BAO-24 étape 2a) : par élément et par jour, temps passés × taux appliqué, par le calcul de `valueActuals`
 * (une seule règle, CH-12). Jamais exposée par une méthode d'API ni par un écran ; aucun contrôle de droit (son consommateur le fera).
 *
 * Taux : la source les lit par le lecteur interne de BAO-5 (`RESOURCE_RATES_SERVICE`, S1-D1), inscrit par le module `resources` ; ces
 * essais jouent le vrai lecteur, aucun faux (un seul l'enveloppe, pour montrer qu'une personne hors liste n'a jamais de taux). Sans le
 * module `resources` : `null`.
 * Dates écrites en dur (lundi 16 et mardi 17 novembre 2026).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ResourcesService } from '../../src/backend/modules/resources/service';
import { RESOURCE_RATES_SERVICE, type ResourceRatesSource } from '../../src/core/resources';
import { NO_VALUED_SOURCE, TIMESHEETS_VALUED_SERVICE, valueActuals, type TimesheetsValuedSource, type TimeEntry } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const MON = '2026-11-16';
const TUE = '2026-11-17';
const WED = '2026-11-18';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function solo(opts: { app?: (e: TestEnv) => BackendApp } = {}) {
  env = testEnv();
  const app = opts.app ? opts.app(env) : env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const people = new Map<string, string>();
  for (const name of ['Claire', 'Paul', 'Hugo']) for (const p of (await app.call('people.add', { name })).people) people.set(p.name, p.id);
  const person = (name: string) => people.get(name)!;
  const action = async (title: string) => (await app.call('items.create', { projectId: alpha, typeKey: 'action', title, fields: { charge: 10 } })).id;
  const setFor = (name: string, itemId: string, day: string, quantity: number) => app.call('timesheets.setFor', { projectId: alpha, personId: person(name), entries: [{ itemId, day, quantity }] });
  /** Taux tels que BAO-5 les rend par l'API (personnes d'aujourd'hui), pour le calcul de référence. */
  const readRates = async () => {
    const r = (await app.call('resources.project', { projectId: alpha })).rates ?? [];
    return r.flatMap((p) => p.entries.map((e) => ({ personId: p.personId, amount: e.amount, currency: e.currency, unit: e.unit })));
  };
  const setRate = (name: string, amount: number) => app.call('resources.setRate', { personId: person(name), amount, currency: '€', unit: 'j' });
  const source = () => app.requireSession().service<TimesheetsValuedSource>(TIMESHEETS_VALUED_SERVICE, () => NO_VALUED_SOURCE);
  const byItem = (v: ReturnType<TimesheetsValuedSource['forProject']>) => (v ? [...v.byItem].map(([id, days]) => [id, days.map((d) => [d.date, d.amount])]) : null);
  const entries = (): TimeEntry[] =>
    app
      .requireSession()
      .db.all<{ item_id: string; person_id: string; day: string; quantity: number; unit: string }>('SELECT item_id, person_id, day, quantity, unit FROM timesheets_entries WHERE project_id = ?', alpha)
      .map((e) => ({ itemId: e.item_id, personId: e.person_id, day: e.day, quantity: e.quantity, unit: e.unit }));
  return { app, alpha, person, action, setFor, setRate, readRates, source, byItem, entries };
}

/** Deux éléments, deux personnes à taux différents : Claire 400 € par j, Paul 300 € par j ; Hugo sans taux. */
async function twoItems() {
  const w = await solo();
  const a = await w.action('Migration');
  const b = await w.action('Recette');
  await w.setRate('Claire', 400);
  await w.setRate('Paul', 300);
  await w.setFor('Claire', a, MON, 2);
  await w.setFor('Paul', a, MON, 1);
  await w.setFor('Claire', a, TUE, 0.5);
  await w.setFor('Paul', b, TUE, 3);
  return { ...w, a, b };
}

describe('BAO-4 S1 : réalisé valorisé par élément et par jour', () => {
  it('deux éléments, deux personnes à taux différents : montants par élément et par jour, écrits à la main', async () => {
    const w = await twoItems();
    const v = w.source().forProject(w.alpha, { until: WED });
    expect(v).not.toBeNull();
    expect([v!.currency, v!.unit, v!.unratedQuantity, v!.otherUnitEntries]).toEqual(['€', 'j', 0, 0]);
    // A : lundi 2 j × 400 + 1 j × 300 = 1 100 ; mardi 0,5 j × 400 = 200. B : mardi 3 j × 300 = 900.
    expect(w.byItem(v)).toEqual([
      [w.a, [[MON, 1100], [TUE, 200]]],
      [w.b, [[TUE, 900]]],
    ]);
  }, 120_000);

  it('temps sans taux : exclu de tout montant, compté dans `unratedQuantity` ; un élément qui n’a que des temps sans taux est absent', async () => {
    const w = await twoItems();
    const c = await w.action('Bilan');
    await w.setFor('Hugo', w.a, MON, 1.5);
    await w.setFor('Hugo', c, TUE, 2);
    const v = w.source().forProject(w.alpha, { until: WED })!;
    expect(v.unratedQuantity).toBe(3.5);
    expect(w.byItem(v)).toEqual([
      [w.a, [[MON, 1100], [TUE, 200]]],
      [w.b, [[TUE, 900]]],
    ]);
    expect(v.byItem.has(c)).toBe(false);
  }, 120_000);

  it('`until` inclus : le jour `until` compte, le lendemain non (montants et temps sans taux)', async () => {
    const w = await twoItems();
    await w.setFor('Hugo', w.b, TUE, 1);
    const monday = w.source().forProject(w.alpha, { until: MON })!;
    expect(w.byItem(monday)).toEqual([[w.a, [[MON, 1100]]]]);
    expect(monday.unratedQuantity).toBe(0);
    const tuesday = w.source().forProject(w.alpha, { until: TUE })!;
    expect(w.byItem(tuesday)).toEqual([
      [w.a, [[MON, 1100], [TUE, 200]]],
      [w.b, [[TUE, 900]]],
    ]);
    expect(tuesday.unratedQuantity).toBe(1);
  }, 120_000);

  it('`reads` faux : l’élément est absent, ses temps sans taux ne sont pas comptés ; `reads` qui lève : `null`', async () => {
    const w = await twoItems();
    await w.setFor('Hugo', w.b, MON, 4);
    const v = w.source().forProject(w.alpha, { until: WED, reads: (id) => id !== w.b })!;
    expect(w.byItem(v)).toEqual([[w.a, [[MON, 1100], [TUE, 200]]]]);
    expect(v.unratedQuantity).toBe(0);
    expect(
      w.source().forProject(w.alpha, {
        until: WED,
        reads: () => {
          throw new Error('lecture');
        },
      }),
    ).toBeNull();
  }, 120_000);

  it('élément à la corbeille (choix prudent de la session) : absent, ses temps sans taux non comptés', async () => {
    const w = await twoItems();
    await w.setFor('Hugo', w.b, MON, 4);
    const item = await w.app.call('items.get', { id: w.b });
    await w.app.call('items.delete', { id: w.b, rev: item.rev });
    const v = w.source().forProject(w.alpha, { until: WED })!;
    expect(w.byItem(v)).toEqual([[w.a, [[MON, 1100], [TUE, 200]]]]);
    expect(v.unratedQuantity).toBe(0);
  }, 120_000);

  it('personne fusionnée : ses temps sont rattachés à la personne gardée et valorisés à son taux', async () => {
    const w = await solo();
    const a = await w.action('Migration');
    await w.setRate('Paul', 300);
    await w.setFor('Claire', a, MON, 2);
    await w.setFor('Paul', a, TUE, 1);
    const before = w.source().forProject(w.alpha, { until: WED })!;
    // Claire n'a pas de taux : ses 2 j ne sont pas valorisés.
    expect(w.byItem(before)).toEqual([[a, [[TUE, 300]]]]);
    expect(before.unratedQuantity).toBe(2);
    await w.app.call('people.merge', { keep: 'Paul', absorb: 'Claire', confirmed: true });
    const after = w.source().forProject(w.alpha, { until: WED })!;
    expect(w.byItem(after)).toEqual([[a, [[MON, 600], [TUE, 300]]]]);
    expect(after.unratedQuantity).toBe(0);
  }, 120_000);

  it('somme des `byItem` égale à `valueActuals(...).total.cost` sur le même jeu (temps sans taux et autre unité compris)', async () => {
    const w = await twoItems();
    await w.setFor('Hugo', w.a, TUE, 1.25);
    await w.setFor('Claire', w.b, WED, 0.75);
    await w.setFor('Paul', w.b, '2026-11-19', 2);
    // Un temps d'une autre unité (méthode migrée depuis la saisie) : ni compté ni converti.
    w.app.requireSession().db.run("UPDATE timesheets_entries SET unit = 'h' WHERE project_id = ? AND day = ?", w.alpha, '2026-11-19');
    const rates = await w.readRates();
    const v = w.source().forProject(w.alpha, { until: WED })!;
    const ref = valueActuals(w.entries(), { rates, context: { unit: 'j', currency: '€' } }, { period: 'day', until: WED });
    const sum = [...v.byItem.values()].flat().reduce((t, d) => t + d.amount, 0);
    expect(sum).toBe(ref.total.cost);
    expect(sum).toBe(1100 + 200 + 900 + 300);
    expect(v.unratedQuantity).toBe(ref.total.unratedQuantity);
    expect(v.otherUnitEntries).toBe(0);
    // Jusqu'au jeudi : le temps en heures est compté à part, comme dans `valueActuals`.
    const thursday = w.source().forProject(w.alpha, { until: '2026-11-19' })!;
    const refThursday = valueActuals(w.entries(), { rates, context: { unit: 'j', currency: '€' } }, { period: 'day', until: '2026-11-19' });
    expect([...thursday.byItem.values()].flat().reduce((t, d) => t + d.amount, 0)).toBe(refThursday.total.cost);
    expect([thursday.otherUnitEntries, refThursday.otherUnitEntries]).toEqual([1, 1]);
  }, 120_000);

  it('arrondi par jour (m3, limite acceptée D-274) : Paul à 10,01 € par j, 0,25 j sur trois jours — jours à 2,50 € (somme 7,50 €), total arrondi une fois à 7,51 € : écart de 1 centime', async () => {
    const w = await solo();
    const a = await w.action('Migration');
    const b = await w.action('Recette');
    await w.setRate('Paul', 10.01);
    await w.setRate('Claire', 100);
    for (const day of [MON, TUE, WED]) await w.setFor('Paul', a, day, 0.25);
    await w.setFor('Claire', b, MON, 1);
    // Hugo n'a pas de taux : son jour sur B n'entre dans aucun montant.
    await w.setFor('Hugo', b, TUE, 1);
    const v = w.source().forProject(w.alpha, { until: WED })!;
    // Attendus écrits à la main. A : 0,25 j × 10,01 € = 2,5025 € chaque jour, arrondi à 2,50 € (aucun demi-centime) ; B : 1 j × 100 € = 100 €.
    expect(w.byItem(v)).toEqual([
      [a, [[MON, 2.5], [TUE, 2.5], [WED, 2.5]]],
      [b, [[MON, 100]]],
    ]);
    expect(v.unratedQuantity).toBe(1);
    const sumOfDays = [...v.byItem.values()].flat().reduce((t, d) => t + d.amount, 0);
    // Somme des jours : 3 × 2,50 + 100 = 107,50 €.
    expect(sumOfDays).toBe(107.5);
    // Total arrondi une seule fois : 0,75 j × 10,01 € = 7,5075 € ; 7,5075 + 100 = 107,5075 € → 107,51 €. Écart avec la somme des jours : 1 centime.
    const ref = valueActuals(w.entries(), { rates: await w.readRates(), context: { unit: 'j', currency: '€' } }, { period: 'day', until: WED });
    expect(ref.total.cost).toBe(107.51);
    expect(Math.round((ref.total.cost - sumOfDays) * 100)).toBe(1);
    // Pas d'écart quand chaque jour tombe au centime (Claire seule : 100 €).
    const claire = valueActuals(w.entries().filter((e) => e.personId === w.person('Claire')), { rates: await w.readRates(), context: { unit: 'j', currency: '€' } }, { period: 'day', until: WED });
    expect(claire.total.cost).toBe(100);
  }, 120_000);
});

describe('BAO-4 S1 : sans source', () => {
  it('sans module des temps : `NO_VALUED_SOURCE`, qui rend `null`', async () => {
    const w = await solo({ app: (e) => e.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'timesheets') }) });
    expect(w.source()).toBe(NO_VALUED_SOURCE);
    expect(w.source().forProject(w.alpha, { until: WED })).toBeNull();
    expect(NO_VALUED_SOURCE.forProject(w.alpha, { until: WED })).toBeNull();
  }, 120_000);

  it('projet inconnu : `null`, jamais une erreur', async () => {
    const w = await twoItems();
    expect(w.source().forProject('inconnu', { until: WED })).toBeNull();
  }, 120_000);

  it('application sans module `resources` (aucun lecteur des taux) : `null`, jamais des montants à 0', async () => {
    const bare = await solo({ app: (e) => e.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'resources') }) });
    const a = await bare.action('Migration');
    await bare.setFor('Claire', a, MON, 1);
    expect(bare.source().forProject(bare.alpha, { until: WED })).toBeNull();
  }, 120_000);
});

describe('BAO-4 S1 avec le lecteur des taux de BAO-5 (S1-D1)', () => {
  const close = async (app: BackendApp, id: string) => {
    const p = (await app.call('projects.get', { id })).project;
    return app.call('projects.close', { id, rev: p.rev, kind: 'approved', comment: 'Clôture de l’essai.' });
  };

  it('vrai lecteur, aucun faux : Paul à 500 € par j, 2 j sur un élément → 1 000 €', async () => {
    const w = await solo();
    const a = await w.action('Migration');
    await w.setRate('Paul', 500);
    await w.setFor('Paul', a, MON, 2);
    const v = w.source().forProject(w.alpha, { until: WED })!;
    expect(w.byItem(v)).toEqual([[a, [[MON, 1000]]]]);
    expect(v.unratedQuantity).toBe(0);
  }, 120_000);

  it('personne retirée de la liste : son temps est sans taux ; même si un lecteur rendait un taux pour elle', async () => {
    // Lecteur réel, enveloppé : il ajoute un taux sous l'identifiant de Hugo (retiré), ce que BAO-5 ne rend jamais.
    let extra: string | null = null;
    const wrapped = BACKEND_MODULES.map((m) =>
      m.id !== 'resources'
        ? m
        : {
            ...m,
            onSessionOpen(session: Parameters<NonNullable<typeof m.onSessionOpen>>[0]) {
              session.service<ResourceRatesSource>(RESOURCE_RATES_SERVICE, (s) => ({
                stored: () => {
                  const view = s.service('resources', (x) => new ResourcesService(x)).storedRates();
                  return view && extra ? { ...view, rates: [...view.rates, { personId: extra, amount: 300, currency: '€', unit: 'j' }] } : view;
                },
              }));
              m.onSessionOpen?.(session);
            },
          },
    );
    for (const app of [undefined, (e: TestEnv) => e.makeApp({ modules: wrapped })]) {
      if (env) env.cleanup();
      extra = null;
      const w = await solo(app ? { app } : {});
      const a = await w.action('Migration');
      await w.setRate('Hugo', 300);
      await w.setRate('Paul', 500);
      await w.setFor('Hugo', a, MON, 1);
      await w.setFor('Paul', a, TUE, 2);
      await w.app.call('people.remove', { id: w.person('Hugo') });
      extra = app ? w.person('Hugo') : null;
      const v = w.source().forProject(w.alpha, { until: WED })!;
      expect(w.byItem(v)).toEqual([[a, [[TUE, 1000]]]]);
      expect(v.unratedQuantity).toBe(1);
    }
  }, 120_000);

  it('projet à la corbeille : `null`', async () => {
    const w = await solo();
    const a = await w.action('Migration');
    await w.setRate('Paul', 500);
    await w.setFor('Paul', a, MON, 2);
    const p = (await w.app.call('projects.get', { id: w.alpha })).project;
    await w.app.call('projects.delete', { id: w.alpha, rev: p.rev });
    expect(w.source().forProject(w.alpha, { until: WED })).toBeNull();
  }, 120_000);

  it('projet clôturé avant la fusion, temps de Claire absorbée par Paul : sans taux, avant et après une écriture de BAO-5 ; les temps de Paul à son taux', async () => {
    const w = await solo();
    const a = await w.action('Migration');
    // Claire est connue de BAO-5 (une affectation, donc une empreinte) mais n'a pas de taux : Paul n'a qu'un taux après la fusion.
    await w.app.call('resources.assign', { projectId: w.alpha, itemId: a, parts: [{ personId: w.person('Claire'), percent: 50 }] });
    await w.setRate('Paul', 500);
    await w.setFor('Claire', a, MON, 1);
    await w.setFor('Paul', a, TUE, 2);
    await close(w.app, w.alpha);
    await w.app.call('people.merge', { keep: 'Paul', absorb: 'Claire', confirmed: true });
    // Le temps de Claire reste sous son identifiant (projet clôturé, D4 point 3).
    const held = () => w.entries().map((e) => [e.personId, e.day]).sort();
    expect(held()).toEqual([[w.person('Claire'), MON], [w.person('Paul'), TUE]].sort());
    const check = () => {
      const v = w.source().forProject(w.alpha, { until: WED })!;
      expect(w.byItem(v)).toEqual([[a, [[TUE, 1000]]]]);
      expect(v.unratedQuantity).toBe(1);
    };
    check();
    // Écriture de BAO-5 qui suit la fusion : taux d'Hugo.
    await w.setRate('Hugo', 300);
    check();
    expect(held()).toEqual([[w.person('Claire'), MON], [w.person('Paul'), TUE]].sort());
  }, 120_000);
});
