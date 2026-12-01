/**
 * BAO-24, étape 2a (UC-18 ; D-264, D-265, D-274) contre le vrai serveur — `finance.earnedValue` : agrégats seuls, et **seulement**
 * pour un compte qui lit tout le projet, les ressources du projet (`resources.project`) et les taux (`resources.setRate` sur
 * l'espace). Le service décide les droits **avant toute autre lecture** (`access.myPermissions`, aucune trace de refus).
 *
 * Cas chiffré de la fiche (« Règles de calcul »), joué par la méthode ; nombres écrits à la main. Méthode d'exemple, charge au
 * mois, lignes du budget datées par « Date de commande ». Jours de travail de départ : lundi au vendredi, fériés de métropole
 * (1er janvier, lundi de Pâques 6 avril 2026) — les dates des tâches les évitent pour que chaque mois porte 1 000 € :
 *
 *   T1 « Migration » : Claire (500 €/j), charge 6 j → 3 000 € ; du 05/01 au 27/03/2026 (20 jours de travail par mois : 1 000 par
 *        mois) ; terminée ; temps de Claire : 2,2 j les 30/01, 27/02 et 10/03 → 3 × 1 100 = 3 300 € de réalisé valorisé ;
 *   T2 « Recette »   : Paul (500 €/j), charge 4 j → 2 000 € ; du 03/03 au 30/04/2026 (21 jours de travail en mars, 21 en avril :
 *        1 000 et 1 000) ; temps de Hugo (600 €/j) : 0,5 j les 05/03 et 25/03 → 600 € ; temps passé 1, reste 4 − 1 = 3 → 25 % ;
 *   L « Licences »   : prévu 1 000 €, datée du 15/02/2026, non terminée, payé 400 €.
 *
 *   Au 31/03/2026 : VP = 3 000 + 1 000 + 1 000 = 5 000 ; VA = 3 000 + 0,25 × 2 000 = 3 500 ; CR = 3 300 + 600 + 400 = 4 300 ;
 *   écart de coût −800 ; écart de délai −1 500 ; CPI 0,81 ; SPI 0,70 ; budget à l'achèvement 6 000 ; projection 7 371,43.
 *   Au 16/03/2026 : VP = 1 000 + 1 000 + 11/20 × 1 000 (T1, mars jusqu'au 27) + 10/21 × 1 000 (T2, du 3 au 31 mars) + 1 000
 *   = 4 026,19 ; CR = 3 300 + 300 + 400 = 4 000 ; VA = 3 500 (avancement d'aujourd'hui) ; CPI 0,88 ; SPI 0,87.
 *   T3 « Pilote » annulée : Claire, charge 2 j, 1 j le 10/02 → 500 € : CR 4 800, CPI 0,73, projection 8 228,57 (D-264).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { EarnedValueSummary } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { NO_VALUED_SOURCE, TIMESHEETS_VALUED_SERVICE, type TimesheetsValuedSource } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

/** Méthode d'exemple : charge au mois, lignes du budget datées par « Date de commande ». */
const METHOD: MethodDefinition = (() => {
  const m = structuredClone(pilotageSimpleMethod());
  m.key = 'exemple.bao24_mois';
  m.name = 'Méthode simple — valeur acquise au mois';
  const finance = m.modules!.finance as { budget: { types: { dateField?: string }[] }; workload: { period: string } };
  finance.workload.period = 'month';
  finance.budget.types[0]!.dateField = 'date_commande';
  return m;
})();
/** La même, sans la partie « charge » de son bloc `finance`. */
const NO_WORKLOAD_METHOD: MethodDefinition = (() => {
  const m = structuredClone(METHOD);
  m.key = 'exemple.bao24_sans_charge';
  m.name = 'Méthode simple — valeur acquise sans charge';
  delete (m.modules!.finance as { workload?: unknown }).workload;
  return m;
})();

const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };
type Role = { fromPreset: string } | { permissions: AccessPermission[] };
const NAMES = ['Claire', 'Paul', 'Hugo', 'Migration', 'Recette', 'Pilote', 'Licences', 'Imprévu'];
const END_MARCH = '2026-03-31';
const MID_MARCH = '2026-03-16';

async function world(options: { method?: MethodDefinition; rates?: Record<string, number>; t3?: boolean } = {}) {
  const method = options.method ?? METHOD;
  env?.cleanup();
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: method });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
  const people = new Map<string, string>();
  for (const name of ['Claire', 'Paul', 'Hugo']) for (const p of (await a.call('people.add', { name })).people) people.set(p.name, p.id);
  const action = (title: string, fields: Record<string, unknown>) => a.call('items.create', { projectId: alpha.id, typeKey: 'action', title, fields } as never);
  const time = (name: string, itemId: string, day: string, quantity: number) =>
    a.call('timesheets.setFor', { projectId: alpha.id, personId: people.get(name)!, entries: [{ itemId, day, quantity }] });
  const t1 = await action('Migration', { responsable: 'Claire', charge: 6, debut: '2026-01-05', echeance: '2026-03-27' });
  const t2 = await action('Recette', { responsable: 'Paul', charge: 4, debut: '2026-03-03', echeance: '2026-04-30' });
  // Sans charge configurée, aucun temps ne se saisit (refus de `timesheets.setFor`).
  if (method === METHOD) {
    for (const day of ['2026-01-30', '2026-02-27', '2026-03-10']) await time('Claire', t1.id, day, 2.2);
    for (const day of ['2026-03-05', '2026-03-25']) await time('Hugo', t2.id, day, 0.5);
  }
  await a.call('items.transition', { id: t1.id, rev: (await a.call('items.get', { id: t1.id })).rev, to: 'terminee' });
  const line = await a.call('items.create', {
    projectId: alpha.id,
    typeKey: 'ligne_budgetaire',
    title: 'Licences',
    fields: { montant_prevu: 1000, montant_realise: 400, date_commande: '2026-02-15' },
  } as never);
  let t3: { id: string } | null = null;
  if (options.t3) {
    t3 = await action('Pilote', { responsable: 'Claire', charge: 2, debut: '2026-02-02', echeance: '2026-02-27' });
    await time('Claire', t3.id, '2026-02-10', 1);
    await a.call('items.transition', { id: t3.id, rev: (await a.call('items.get', { id: t3.id })).rev, to: 'annulee', comment: 'Abandon du pilote' } as never);
  }
  const setRates = async (rates: Record<string, number>) => {
    for (const [name, amount] of Object.entries(rates)) await a.call('resources.setRate', { personId: people.get(name)!, amount, currency: '€', unit: 'j' });
  };
  await setRates(options.rates ?? { Claire: 500, Paul: 500, Hugo: 600 });
  return { a, alpha, people, t1, t2, t3, line, setRates, time };
}

async function team(options: Parameters<typeof world>[0] = {}) {
  const w = await world(options);
  const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  const member = async (name: string, role: Role, scope: Scope = WS) => {
    await w.a.call('access.selectAccount', { accountId: admin.id });
    const acc = await w.a.call('access.createAccount', { name });
    const r = await w.a.call('access.createRole', { name: `Rôle de ${name}`, ...role });
    await w.a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    await w.a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const as = (accountId: string) => w.a.call('access.selectAccount', { accountId });
  return { ...w, admin, member, as };
}

const denials = (a: BackendApp) => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
const ev = (w: { a: BackendApp; alpha: { id: string } }, asOf: string = END_MARCH) => w.a.call('finance.earnedValue', { projectId: w.alpha.id, asOf });
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const typeOnly = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });

/** Espions : méthodes appelées par l'API (appels imbriqués compris) et lectures de la source S1. */
function spy(a: BackendApp) {
  const called: string[] = [];
  const real = a.call.bind(a);
  (a as { call: unknown }).call = (method: string, params: unknown) => {
    called.push(method);
    return (real as (m: string, p: unknown) => Promise<unknown>)(method, params);
  };
  const source = a.requireSession().service<TimesheetsValuedSource>(TIMESHEETS_VALUED_SERVICE, () => NO_VALUED_SOURCE) as { forProject: TimesheetsValuedSource['forProject'] };
  const realSource = source.forProject;
  let sourceReads = 0;
  source.forProject = (projectId, options) => {
    sourceReads++;
    return realSource(projectId, options);
  };
  return {
    called,
    sourceReads: () => sourceReads,
    restore() {
      (a as { call: unknown }).call = real;
      source.forProject = realSource;
    },
  };
}

const FIGURES = ['plannedValue', 'earnedValue', 'actualCost', 'costVariance', 'scheduleVariance', 'cpi', 'spi', 'budgetAtCompletion', 'estimateAtCompletion'] as const;

/** Aucun chiffre, aucune liste, et les mêmes valeurs fixes quel que soit le projet : rien n'y dépend d'une donnée lue. */
function expectNoFigure(s: EarnedValueSummary, asOf: string = END_MARCH) {
  for (const key of FIGURES) expect(s[key], key).toBeNull();
  expect([s.periods, s.excluded, s.explanations]).toEqual([[], [], []]);
  expect({ linesCounted: s.linesCounted, currency: s.currency, asOf: s.asOf, periodKind: s.periodKind, calendarDays: s.calendarDays }).toEqual({
    linesCounted: false,
    currency: '',
    asOf,
    periodKind: 'month',
    calendarDays: false,
  });
  const text = JSON.stringify(s);
  // Aucun nombre hors de la date d'état.
  expect(text.replaceAll(asOf, '')).not.toMatch(/\d/);
  for (const n of NAMES) expect(text, n).not.toContain(n);
}

function expectCase(s: EarnedValueSummary) {
  expect(s).toMatchObject({ status: 'shown', peopleReason: 'counted', linesCounted: true, currency: '€', asOf: END_MARCH, periodKind: 'month', calendarDays: false, message: null });
  expect(s.plannedValue).toBe(5000);
  expect(s.earnedValue).toBe(3500);
  expect(s.actualCost).toBe(4300);
  expect(s.costVariance).toBe(-800);
  expect(s.scheduleVariance).toBe(-1500);
  expect(s.cpi).toBe(0.81);
  expect(s.spi).toBe(0.7);
  expect(s.budgetAtCompletion).toBe(6000);
  expect(s.estimateAtCompletion).toBe(7371.43);
}

describe('BAO-24 étape 2a — `finance.earnedValue` : cas chiffré de la fiche, par la méthode', () => {
  it('mode individuel, au 31/03/2026 : VP 5 000, VA 3 500, CR 4 300, CPI 0,81, SPI 0,70, projection 7 371,43 ; agrégats seuls', async () => {
    const w = await world();
    const s = await ev(w);
    expectCase(s);
    // Séries au mois : prévu 1 000 en janvier, 2 000 en février (T1 + ligne), 2 000 en mars, 1 000 en avril (à venir).
    expect(s.periods.map((p) => [p.key, p.status, p.planned, p.plannedCumulative, p.actual, p.actualCumulative, p.earnedCumulative])).toEqual([
      ['2026-01', 'past', 1000, 1000, 1100, 1100, null],
      ['2026-02', 'past', 2000, 3000, 1500, 2600, null],
      ['2026-03', 'current', 2000, 5000, 1700, 4300, 3500],
      ['2026-04', 'future', 1000, 6000, null, null, null],
    ]);
    expect(s.excluded).toEqual([]);
    // Mots (D-271, réponse 11) : « réalisé valorisé » pour les temps, « payé » pour les lignes ; « projection par la valeur acquise ».
    const text = (key: string) => s.explanations.find((e) => e.key === key)!.text;
    expect(text('actualCost')).toContain('réalisé valorisé daté jusqu’au 31/03/2026 inclus, plus le payé des lignes budgétaires');
    expect(text('estimateAtCompletion')).toMatch(/^Projection par la valeur acquise : /);
    expect(JSON.stringify(s)).not.toContain('coût final estimé');
    // Limite dite : l'avancement est celui d'aujourd'hui.
    expect(text('note.progress')).toContain('aujourd’hui');
    // Aucun identifiant, titre, nom de personne ; ni taux (500, 600), ni coût d'un seul élément hors des totaux.
    const all = JSON.stringify(s);
    for (const n of NAMES) expect(all, n).not.toContain(n);
    for (const id of [w.alpha.id, w.t1.id, w.t2.id, w.line.id, ...w.people.values()]) expect(all).not.toContain(id);
    expect(Object.keys(s).sort()).toEqual(
      ['actualCost', 'asOf', 'budgetAtCompletion', 'calendarDays', 'costVariance', 'cpi', 'currency', 'earnedValue', 'estimateAtCompletion', 'excluded', 'explanations',
        'linesCounted', 'message', 'peopleReason', 'periodKind', 'periods', 'plannedValue', 'scheduleVariance', 'spi', 'status'],
    );
  }, 60_000);

  it('date d’état prise en compte : au 16/03/2026, VP 4 026,19 (prorata des jours de travail), CR 4 000, CPI 0,88, SPI 0,87', async () => {
    const w = await world();
    const s = await ev(w, MID_MARCH);
    expect(s.asOf).toBe(MID_MARCH);
    expect(s.plannedValue).toBe(4026.19);
    expect(s.actualCost).toBe(4000);
    expect(s.earnedValue).toBe(3500);
    expect(s.cpi).toBe(0.88);
    expect(s.spi).toBe(0.87);
    expect(s.periods.find((p) => p.key === '2026-03')).toMatchObject({ status: 'current', actual: 1400, actualCumulative: 4000 });
  }, 60_000);

  it('sans date d’état : le jour du serveur (UTC) ; date impossible : refusée avant toute lecture', async () => {
    const w = await world();
    const s = await w.a.call('finance.earnedValue', { projectId: w.alpha.id });
    expect(s.asOf).toBe(w.a.requireSession().now().slice(0, 10));
    // Le jour de l'essai est après avril 2026 : tout le prévu est passé, tout le réalisé daté compte.
    expect([s.plannedValue, s.actualCost, s.earnedValue]).toEqual([6000, 4300, 3500]);
    const probe = spy(w.a);
    await expect(w.a.call('finance.earnedValue', { projectId: w.alpha.id, asOf: '2026-02-31' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.a.call('finance.earnedValue', { projectId: w.alpha.id, asOf: '31/03/2026' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    probe.restore();
    expect(probe.called).toEqual(['finance.earnedValue', 'finance.earnedValue']);
  }, 60_000);

  it('T3 annulée, 500 € de réalisé valorisé daté du 10/02 (D-264) : CR 4 800, CPI 0,73, projection 8 228,57 ; VP, VA, budget inchangés', async () => {
    const w = await world({ t3: true });
    const s = await ev(w);
    expect([s.plannedValue, s.earnedValue, s.budgetAtCompletion, s.spi]).toEqual([5000, 3500, 6000, 0.7]);
    expect(s.actualCost).toBe(4800);
    expect(s.costVariance).toBe(-1300);
    expect(s.cpi).toBe(0.73);
    expect(s.estimateAtCompletion).toBe(8228.57);
    // Le réalisé valorisé d'une tâche n'est jamais dit « payé ».
    expect(s.excluded).toEqual([
      { kind: 'task', reason: 'cancelled', count: 1, countedActual: 500, uncountedActual: 0, text: '1 tâche annulée : hors de la valeur acquise ; réalisé valorisé compté au coût réel : 500.' },
    ]);
    expect(s.periods.find((p) => p.key === '2026-02')).toMatchObject({ actual: 2000, actualCumulative: 3100 });
    // Daté après la date d'état : hors du coût réel (1 100 = le seul temps de T1 du 30/01). La source S1 ne rend que les jours
    // jusqu'à la date d'état : ce réalisé n'est donc pas dit « daté après » (limite écrite au journal de la fiche).
    const before = await ev(w, '2026-02-09');
    expect(before.actualCost).toBe(1100);
    expect(before.excluded).toEqual([{ kind: 'task', reason: 'cancelled', count: 1, countedActual: 0, uncountedActual: 0, text: '1 tâche annulée : hors de la valeur acquise.' }]);
  }, 60_000);

  it('temps sur une tâche sans charge saisie (hors du coût budgété) : au coût réel comme élément écarté, et c’est dit', async () => {
    const w = await world();
    const extra = await w.a.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: 'Imprévu', fields: { responsable: 'Claire' } } as never);
    await w.time('Claire', extra.id, '2026-03-12', 1);
    const s = await ev(w);
    expect([s.plannedValue, s.earnedValue, s.budgetAtCompletion]).toEqual([5000, 3500, 6000]);
    expect(s.actualCost).toBe(4800);
    expect(s.excluded).toEqual([
      { kind: 'task', reason: 'noCost', count: 1, countedActual: 500, uncountedActual: 0, text: '1 tâche sans coût budgété : hors de la valeur acquise ; réalisé valorisé compté au coût réel : 500.' },
    ]);
  }, 60_000);

  it('temps sans taux : jamais un montant à 0 à sa place — en partie : `counted` et la réponse le dit ; aucun taux : `no_rate`', async () => {
    // Hugo sans taux : ses 1 j sur T2 ne valent rien, et sont dits.
    const partial = await world({ rates: { Claire: 500, Paul: 500 } });
    const s = await ev(partial);
    expect(s).toMatchObject({ status: 'shown', peopleReason: 'counted', actualCost: 3700, earnedValue: 3500, message: null });
    expect(s.explanations.find((e) => e.key === 'note.unrated')!.text).toBe('Temps passés sans taux appliqué : 1 j, comptés dans aucun coût.');
    // Aucun taux : seules les lignes du budget entrent, et la phrase le dit.
    const none = await world({ rates: {} });
    const n = await ev(none);
    expect(n).toMatchObject({ status: 'shown', peopleReason: 'no_rate', linesCounted: true, plannedValue: 1000, earnedValue: 0, actualCost: 400, budgetAtCompletion: 1000 });
    expect(n.message).toBe('Coût des personnes non compté : aucun taux appliqué. Seules les lignes du budget entrent dans ces chiffres.');
    expect(n.excluded).toEqual([expect.objectContaining({ kind: 'task', reason: 'noCost', count: 2, countedActual: 0, uncountedActual: 0 })]);
  }, 60_000);

  it('aucune charge ni aucun temps : `no_load` ; méthode sans charge configurée : `not_configured`, pas `unavailable`', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    await a.call('methods.importDefinition', { definition: METHOD });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
    await a.call('items.create', { projectId: alpha.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 1000, date_commande: '2026-02-15' } } as never);
    const empty = await ev({ a, alpha });
    expect(empty).toMatchObject({ status: 'shown', peopleReason: 'no_load', plannedValue: 1000, actualCost: 0, cpi: null });
    expect(empty.message).toBe('Coût des personnes non compté : aucune charge ni aucun temps passé. Seules les lignes du budget entrent dans ces chiffres.');

    const w = await world({ method: NO_WORKLOAD_METHOD });
    const probe = spy(w.a);
    const s = await ev(w);
    probe.restore();
    expect(s.status).toBe('not_configured');
    expect(s.peopleReason).toBeNull();
    expect(s.message).toBe('Valeur acquise non calculée : la méthode de ce projet ne configure pas à la fois le budget et la charge.');
    expectNoFigure(s);
    // Décidé avant la source S1 (qui rendrait `null` sans charge configurée) et avant toute lecture du projet.
    expect(probe.called).toEqual(['finance.earnedValue', 'access.myPermissions', 'access.myPermissions', 'finance.config']);
    expect(probe.sourceReads()).toBe(0);
  }, 60_000);
});

describe('BAO-24 étape 2a, relance 1 — plafond de l’avancement (D-274, réponse 18), de bout en bout par l’API', () => {
  /** « Recette » seule : Paul (500 €/j), charge 4 j → 2 000 € ; du 03/03 au 30/04/2026 ; 5 j saisis en mars → 2 500 € de réalisé valorisé. */
  async function recette(days: readonly string[] = ['2026-03-04', '2026-03-05', '2026-03-06', '2026-03-09', '2026-03-10']) {
    env?.cleanup();
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    await a.call('methods.importDefinition', { definition: METHOD });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
    const paul = (await a.call('people.add', { name: 'Paul' })).people.find((p) => p.name === 'Paul')!;
    const task = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Recette', fields: { responsable: 'Paul', charge: 4, debut: '2026-03-03', echeance: '2026-04-30' } } as never);
    for (const day of days) {
      await a.call('timesheets.setFor', { projectId: alpha.id, personId: paul.id, entries: [{ itemId: task.id, day, quantity: 1 }] });
    }
    await a.call('resources.setRate', { personId: paul.id, amount: 500, currency: '€', unit: 'j' });
    return { a, alpha, task };
  }
  const END_APRIL = '2026-04-30';
  const figures = (s: EarnedValueSummary) => [s.plannedValue, s.earnedValue, s.actualCost, s.spi, s.cpi];

  it('4 j prévus, 5 j saisis, non terminée, reste seulement calculé : 4 ÷ 5 = 80 % → VA 1 600, SPI 0,80, CPI 0,64 ; reste réestimé à 0 : 100 % ; terminée : 100 %', async () => {
    const w = await recette();
    // L'onglet « Temps » calcule un reste de 0 (prévu 4 − passé 5, borné à 0), jamais saisi à la main.
    const row = (await w.a.call('timesheets.summary', { projectId: w.alpha.id })).rows.find((r) => r.itemId === w.task.id)!;
    expect([row.planned, row.actual, row.remaining, row.remainingSource]).toEqual([4, 5, 0, 'computed']);
    const capped = await ev(w, END_APRIL);
    expect(capped).toMatchObject({ status: 'shown', peopleReason: 'counted' });
    expect(figures(capped)).toEqual([2000, 1600, 2500, 0.8, 0.64]);
    expect(capped.explanations.find((e) => e.key === 'earnedValue')!.text).toContain('au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷ passé');

    // Paul réestime lui-même son reste à 0 : c'est son chiffre qui compte.
    await w.a.call('timesheets.setRemaining', { projectId: w.alpha.id, itemId: w.task.id, remaining: 0 });
    expect(figures(await ev(w, END_APRIL))).toEqual([2000, 2000, 2500, 1, 0.8]);

    // Réestimation retirée : le reste redevient calculé, le plafond revient.
    await w.a.call('timesheets.setRemaining', { projectId: w.alpha.id, itemId: w.task.id, remaining: null });
    expect(figures(await ev(w, END_APRIL))).toEqual([2000, 1600, 2500, 0.8, 0.64]);

    // Terminée : 100 % (question 4).
    await w.a.call('items.transition', { id: w.task.id, rev: (await w.a.call('items.get', { id: w.task.id })).rev, to: 'terminee' });
    expect(figures(await ev(w, END_APRIL))).toEqual([2000, 2000, 2500, 1, 0.8]);
  }, 60_000);

  it('réponse 19 : 4 j saisis sur 4 prévus, non terminée, reste seulement calculé → au plus 90 % : VA 1 800, SPI 0,90, CPI 0,90 ; réestimé à 0 : 100 % ; terminée : 100 %', async () => {
    const w = await recette(['2026-03-04', '2026-03-05', '2026-03-06', '2026-03-09']);
    const row = (await w.a.call('timesheets.summary', { projectId: w.alpha.id })).rows.find((r) => r.itemId === w.task.id)!;
    expect([row.planned, row.actual, row.remaining, row.remainingSource]).toEqual([4, 4, 0, 'computed']);
    const capped = await ev(w, END_APRIL);
    expect(capped).toMatchObject({ status: 'shown', peopleReason: 'counted' });
    expect(figures(capped)).toEqual([2000, 1800, 2000, 0.9, 0.9]);
    expect(capped.estimateAtCompletion).toBe(2222.22);
    expect(capped.explanations.find((e) => e.key === 'earnedValue')!.text).toContain('au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷ passé');

    // Paul réestime lui-même son reste à 0 : 100 %.
    await w.a.call('timesheets.setRemaining', { projectId: w.alpha.id, itemId: w.task.id, remaining: 0 });
    expect(figures(await ev(w, END_APRIL))).toEqual([2000, 2000, 2000, 1, 1]);

    // Réestimation retirée : la borne de 90 % revient.
    await w.a.call('timesheets.setRemaining', { projectId: w.alpha.id, itemId: w.task.id, remaining: null });
    expect(figures(await ev(w, END_APRIL))).toEqual([2000, 1800, 2000, 0.9, 0.9]);

    // Terminée : 100 %.
    await w.a.call('items.transition', { id: w.task.id, rev: (await w.a.call('items.get', { id: w.task.id })).rev, to: 'terminee' });
    expect(figures(await ev(w, END_APRIL))).toEqual([2000, 2000, 2000, 1, 1]);
  }, 60_000);
});

describe('BAO-24 étape 2a — lectures internes en échec : `unavailable`, jamais un chiffre partiel ni un texte d’erreur', () => {
  it('source S1 absente (`null`) : `unavailable`, pas un coût réel à 0', async () => {
    const w = await world();
    const source = w.a.requireSession().service<TimesheetsValuedSource>(TIMESHEETS_VALUED_SERVICE, () => NO_VALUED_SOURCE) as { forProject: TimesheetsValuedSource['forProject'] };
    source.forProject = () => null;
    const s = await ev(w);
    expect(s).toMatchObject({ status: 'unavailable', peopleReason: null });
    expect(s.message).toBe('Valeur acquise non calculée : une lecture a échoué (ni un droit manquant, ni un montant nul).');
    expectNoFigure(s);
  }, 60_000);

  it('`resources.project` qui lève : `unavailable`, aucun texte d’erreur dans la réponse, rien au Journal', async () => {
    const t = await team();
    const real = t.a.call.bind(t.a);
    (t.a as { call: unknown }).call = (method: string, params: unknown) => {
      if (method === 'resources.project') return Promise.reject(new Error('Taux de Claire illisible : 500 € par j'));
      return (real as (m: string, p: unknown) => Promise<unknown>)(method, params);
    };
    const events = () => t.a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const before = events();
    const s = await ev(t);
    (t.a as { call: unknown }).call = real;
    expect(s.status).toBe('unavailable');
    expectNoFigure(s);
    expect(JSON.stringify(s)).not.toMatch(/illisible|Claire|500/);
    expect(events()).toBe(before);
  }, 60_000);

  it('jours de travail illisibles (`readCalendars` lève) : repli sur les jours du calendrier, `calendarDays` vrai, et c’est dit — jamais `unavailable`', async () => {
    const w = await world();
    // Les tables des jours de travail deviennent illisibles, elles seules, le temps de l'appel.
    const db = w.a.requireSession().db as unknown as Record<'all' | 'get', (sql: string, ...args: unknown[]) => unknown>;
    const real = { all: db.all.bind(db), get: db.get.bind(db) };
    let refused = 0;
    for (const k of ['all', 'get'] as const) {
      db[k] = (sql, ...args) => {
        if (/workcal_/.test(sql)) {
          refused++;
          throw new Error('jours de travail illisibles');
        }
        return real[k](sql, ...args);
      };
    }
    let s: EarnedValueSummary;
    try {
      s = await ev(w, MID_MARCH);
    } finally {
      db.all = real.all;
      db.get = real.get;
    }
    expect(refused).toBeGreaterThan(0);
    expect(s).toMatchObject({ status: 'shown', peopleReason: 'counted', calendarDays: true, earnedValue: 3500, actualCost: 4000, budgetAtCompletion: 6000 });
    // À la main, en jours du calendrier : T1 du 05/01 au 27/03 = 82 j (27 en janvier, 28 en février, 27 en mars, 16 jusqu'au 16/03) :
    // 3 000 × (27 + 28 + 16) ÷ 82 = 2 597,56 ; T2 du 03/03 au 30/04 = 59 j, 14 jusqu'au 16/03 : 2 000 × 14 ÷ 59 = 474,58 ; ligne 1 000.
    expect(s.plannedValue).toBe(4072.14);
    expect(s.explanations.find((e) => e.key === 'plannedValue')!.text).toContain('jours du calendrier (jours de travail non lus)');
    expect(JSON.stringify(s)).not.toContain('illisibles');
  }, 60_000);

  it('aperçu des droits illisible : `unavailable`, aucun autre appel', async () => {
    const w = await world();
    const called: string[] = [];
    const real = w.a.call.bind(w.a);
    (w.a as { call: unknown }).call = (method: string, params: unknown) => {
      called.push(method);
      if (method === 'access.myPermissions') return Promise.reject(new Error('aperçu illisible'));
      return (real as (m: string, p: unknown) => Promise<unknown>)(method, params);
    };
    const s = await ev(w);
    (w.a as { call: unknown }).call = real;
    expect(s.status).toBe('unavailable');
    expectNoFigure(s);
    expect(called).toEqual(['finance.earnedValue', 'access.myPermissions']);
  }, 60_000);
});

describe('BAO-24 étape 2a — en équipe : droits décidés avant toute lecture, aucun refus inscrit', () => {
  it('Administrateur et Responsable de projet de l’espace : les chiffres, aucun refus', async () => {
    const t = await team();
    expectCase(await ev(t));
    await t.member('Rose Pilote', { fromPreset: 'responsable-projet' });
    const before = denials(t.a);
    expectCase(await ev(t));
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('compte limité à un type : `partial_read`, aucun chiffre, aucun autre appel, aucun `access.denied` ; réponse égale quel que soit le taux', async () => {
    const t = await team();
    const acc = await t.member('Carla Partielle', { permissions: [group('projects'), group('finance'), capability('resources.setRate'), typeOnly('action')] });
    const mine = await t.a.call('access.myPermissions', { projectId: t.alpha.id });
    expect(mine.capabilities.find((c) => c.method === 'items.list')!.decision).toBe('partial');
    expect(mine.capabilities.find((c) => c.method === 'finance.earnedValue')!.decision).toBe('granted');
    const before = denials(t.a);
    const probe = spy(t.a);
    const s = await ev(t);
    probe.restore();
    expect(probe.called).toEqual(['finance.earnedValue', 'access.myPermissions']);
    expect(probe.sourceReads()).toBe(0);
    expect(s).toMatchObject({ status: 'partial_read', peopleReason: null, message: 'Valeur acquise non calculée : lecture partielle du projet.' });
    expectNoFigure(s);
    expect(denials(t.a)).toBe(before);
    // Deux taux, même réponse.
    await t.as(t.admin.id);
    await t.setRates({ Claire: 900, Paul: 120, Hugo: 75 });
    await t.as(acc.id);
    expect(await ev(t)).toEqual(s);
    expect(denials(t.a)).toBe(before);
    // Contre-épreuve : la liste de tout le projet, elle, est refusée et inscrite à ce compte.
    await expect(t.a.call('items.list', { projectId: t.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(denials(t.a)).toBe(before + 1);
  }, 60_000);

  it.each(['observateur', 'contributeur', 'valideur'])('%s (lit le projet, pas les taux) : `no_right`, aucun chiffre, ni `resources.project`, ni `timesheets.summary`, ni la source S1 ; deux taux, même réponse', async (preset) => {
    const t = await team();
    const acc = await t.member('Sam Lecteur', { fromPreset: preset });
    const before = denials(t.a);
    const probe = spy(t.a);
    const s = await ev(t);
    probe.restore();
    expect(probe.called).toEqual(['finance.earnedValue', 'access.myPermissions', 'access.myPermissions']);
    expect(probe.sourceReads()).toBe(0);
    expect(s).toMatchObject({ status: 'shown', peopleReason: 'no_right', message: 'Valeur acquise non calculée : votre compte ne lit pas le coût des personnes.' });
    expectNoFigure(s);
    expect(denials(t.a)).toBe(before);
    await t.as(t.admin.id);
    await t.setRates({ Claire: 900, Paul: 120, Hugo: 75 });
    await t.as(acc.id);
    expect(await ev(t)).toEqual(s);
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  /** Compte de la relecture du moment C : capacités données une à une (aucun groupe de lecture hors des éléments). */
  const ONE_BY_ONE = ['projects.get', 'finance.earnedValue', 'finance.config', 'finance.budget', 'resources.project', 'resources.setRate'];
  const oneByOne = (without?: string): AccessPermission[] => [group('items'), ...ONE_BY_ONE.filter((m) => m !== without).map(capability)];

  it('R1, contre-épreuve : le compte aux capacités une à une, complet, lit les chiffres', async () => {
    const t = await team();
    await t.member('Tom Complet', { permissions: oneByOne() });
    const before = denials(t.a);
    expectCase(await ev(t));
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it.each(['finance.config', 'finance.budget', 'projects.get'])('R1 : compte aux capacités une à une, sans `%s` : `partial_read`, aucun chiffre, aucun autre appel, aucun `access.denied` ; réponse égale quel que soit le taux', async (missing) => {
    const t = await team();
    const acc = await t.member('Tom Presque', { permissions: oneByOne(missing) });
    const mine = await t.a.call('access.myPermissions', { projectId: t.alpha.id });
    const decision = (method: string) => mine.capabilities.find((c) => c.method === method)?.decision;
    expect(decision('items.list')).toBe('granted');
    expect(decision('finance.earnedValue')).toBe('granted');
    expect(['always', 'granted']).not.toContain(decision(missing));
    const before = denials(t.a);
    const probe = spy(t.a);
    const s = await ev(t);
    probe.restore();
    expect(probe.called).toEqual(['finance.earnedValue', 'access.myPermissions']);
    expect(probe.sourceReads()).toBe(0);
    expect(s).toMatchObject({ status: 'partial_read', peopleReason: null, message: 'Valeur acquise non calculée : lecture partielle du projet.' });
    expectNoFigure(s);
    expect(denials(t.a)).toBe(before);
    // Deux taux, même réponse.
    await t.as(t.admin.id);
    await t.setRates({ Claire: 900, Paul: 120, Hugo: 75 });
    await t.as(acc.id);
    expect(await ev(t)).toEqual(s);
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('Responsable limité au projet (taux accordés dans l’aperçu du projet, pas sur l’espace) : `no_right`', async () => {
    const t = await team();
    await t.member('Léa Limitée', { fromPreset: 'responsable-projet' }, { kind: 'project', projectId: t.alpha.id });
    // L'aperçu demandé avec le projet accorde `resources.setRate` ; demandé sur l'espace, non : seul ce dernier compte.
    const decision = async (projectId?: string) => (await t.a.call('access.myPermissions', projectId ? { projectId } : undefined)).capabilities.find((c) => c.method === 'resources.setRate')!.decision;
    expect(await decision(t.alpha.id)).toBe('granted');
    expect(await decision()).toBe('partial');
    const before = denials(t.a);
    const probe = spy(t.a);
    const s = await ev(t);
    probe.restore();
    expect(probe.called).toEqual(['finance.earnedValue', 'access.myPermissions', 'access.myPermissions']);
    expect(probe.sourceReads()).toBe(0);
    expect(s.peopleReason).toBe('no_right');
    expectNoFigure(s);
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('taux sur l’espace mais pas `resources.project` sur le projet : `no_right`, un seul aperçu lu, aucun refus', async () => {
    const t = await team();
    await t.member('Tom Taux', { permissions: [group('projects'), group('items'), capability('finance.earnedValue'), capability('finance.budget'), capability('finance.config'), capability('resources.setRate')] });
    const mine = await t.a.call('access.myPermissions', { projectId: t.alpha.id });
    expect(mine.capabilities.find((c) => c.method === 'items.list')!.decision).toBe('granted');
    expect(mine.capabilities.find((c) => c.method === 'resources.project')!.decision).toBe('denied');
    expect((await t.a.call('access.myPermissions')).capabilities.find((c) => c.method === 'resources.setRate')!.decision).toBe('granted');
    const before = denials(t.a);
    const probe = spy(t.a);
    const s = await ev(t);
    probe.restore();
    expect(probe.called).toEqual(['finance.earnedValue', 'access.myPermissions']);
    expect(probe.sourceReads()).toBe(0);
    expect(s.peopleReason).toBe('no_right');
    expectNoFigure(s);
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('sans le droit des taux **et** méthode sans charge : `no_right` (le compte ne distingue pas) ; lecture partielle et méthode sans charge : `partial_read`', async () => {
    const t = await team({ method: NO_WORKLOAD_METHOD });
    await t.member('Sam Lecteur', { fromPreset: 'observateur' });
    const probe = spy(t.a);
    const s = await ev(t);
    probe.restore();
    expect(s).toMatchObject({ status: 'shown', peopleReason: 'no_right' });
    expectNoFigure(s);
    expect(probe.called).toEqual(['finance.earnedValue', 'access.myPermissions', 'access.myPermissions']);
    await t.member('Carla Partielle', { permissions: [group('projects'), group('finance'), typeOnly('action')] });
    const before = denials(t.a);
    expect((await ev(t)).status).toBe('partial_read');
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('`resources.project` qui rend `rateAccess: false` malgré l’aperçu : `no_right`, aucun chiffre, la source S1 n’est pas lue', async () => {
    const t = await team();
    const real = t.a.call.bind(t.a);
    (t.a as { call: unknown }).call = async (method: string, params: unknown) => {
      const result = await (real as (m: string, p: unknown) => Promise<unknown>)(method, params);
      return method === 'resources.project' ? { ...(result as object), rateAccess: false, rates: null, cost: null } : result;
    };
    const probe = spy(t.a);
    const s = await ev(t);
    probe.restore();
    (t.a as { call: unknown }).call = real;
    expect(s).toMatchObject({ status: 'shown', peopleReason: 'no_right' });
    expectNoFigure(s);
    expect(probe.sourceReads()).toBe(0);
    expect(probe.called).not.toContain('timesheets.summary');
  }, 60_000);

  it('compte sans « Lire la valeur acquise » : refusé par le contrôle d’accès (méthode au catalogue, groupe « Budget et charge »)', async () => {
    const t = await team();
    await t.member('Ida Éléments', { permissions: [group('projects'), group('items')] });
    await expect(ev(t)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);
});
