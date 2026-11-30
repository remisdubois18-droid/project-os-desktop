/**
 * BAO-4, source S1 du réalisé valorisé (UC-15, UC-18 ; D-274) — source **interne au serveur** `TIMESHEETS_VALUED_SERVICE`, lue plus tard
 * par la valeur acquise (BAO-24 étape 2a) : par élément et par jour, temps passés × taux appliqué, par le calcul de `valueActuals`
 * (une seule règle, CH-12). Jamais exposée par une méthode d'API ni par un écran ; aucun contrôle de droit (son consommateur le fera).
 *
 * Taux : aucune clé de service de BAO-5 ne rend aujourd'hui les taux enregistrés à un autre module (demande S1-D1 de la fiche). La
 * source les lit par la clé **proposée** `resources.rates` ; ces essais l'inscrivent avec les taux que BAO-5 rend lui-même
 * (`resources.project`, personnes déjà résolues), jamais des taux écrits à côté. Sans ce lecteur : `null`.
 * Dates écrites en dur (lundi 16 et mardi 17 novembre 2026).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { StoredRate } from '../../src/core/resources';
import { NO_VALUED_SOURCE, TIMESHEETS_VALUED_SERVICE, valueActuals, type TimesheetsValuedSource, type TimeEntry } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const MON = '2026-11-16';
const TUE = '2026-11-17';
const WED = '2026-11-18';
/** Clé proposée du lecteur des taux de BAO-5 (demande S1-D1) ; à remplacer par la constante de `src/core/resources` quand elle existera. */
const RATES_KEY = 'resources.rates';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function solo(opts: { rates?: boolean; app?: (e: TestEnv) => BackendApp } = {}) {
  env = testEnv();
  const app = opts.app ? opts.app(env) : env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  // Lecteur des taux : inscrit avant toute lecture de la source, rempli plus tard par la lecture de BAO-5.
  let rates: StoredRate[] = [];
  if (opts.rates !== false) app.requireSession().service(RATES_KEY, () => ({ stored: (): readonly StoredRate[] => rates }));
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const people = new Map<string, string>();
  for (const name of ['Claire', 'Paul', 'Hugo']) for (const p of (await app.call('people.add', { name })).people) people.set(p.name, p.id);
  const person = (name: string) => people.get(name)!;
  const action = async (title: string) => (await app.call('items.create', { projectId: alpha, typeKey: 'action', title, fields: { charge: 10 } })).id;
  const setFor = (name: string, itemId: string, day: string, quantity: number) => app.call('timesheets.setFor', { projectId: alpha, personId: person(name), entries: [{ itemId, day, quantity }] });
  /** Taux tels que BAO-5 les rend (personnes d'aujourd'hui) : ceux que son lecteur donnerait. */
  const readRates = async () => {
    const r = (await app.call('resources.project', { projectId: alpha })).rates ?? [];
    rates = r.flatMap((p) => p.entries.map((e) => ({ personId: p.personId, amount: e.amount, currency: e.currency, unit: e.unit })));
    return rates;
  };
  const setRate = async (name: string, amount: number) => {
    await app.call('resources.setRate', { personId: person(name), amount, currency: '€', unit: 'j' });
    await readRates();
  };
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
    await w.readRates();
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

  it('aucun lecteur des taux inscrit (BAO-5 ne l’inscrit pas encore, demande S1-D1) : `null`, jamais des montants à 0', async () => {
    const bare = await solo({ rates: false });
    const a = await bare.action('Migration');
    await bare.setFor('Claire', a, MON, 1);
    expect(bare.source().forProject(bare.alpha, { until: WED })).toBeNull();
  }, 120_000);
});
