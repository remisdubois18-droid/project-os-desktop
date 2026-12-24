/**
 * Mandat D-288, tranche x-d2 (EXT-D2, EXT-D5, S19, EXT-D3 ; décision D-290, Q10) — règles pures de l'effet d'une économie approuvée
 * (`src/core/changes/report-budget.ts`) : montant de l'économie (même règle du signe que le report), enveloppe libérée et ses cas prudents
 * (jamais négative), lignes qui peuvent porter ou recevoir l'économie, prévu changé (jamais négatif), réaffectation à prévu total
 * inchangé, effet posé des décisions (libérée sur l'enveloppe seule ou aussi sur le prévu d'une ligne, réaffectée, réaffectation
 * interrompue, à constater plus tard par défaut ; une trace du report l'emporte) et part des décisions dans l'écart du prévu (hausses
 * reportées, économies libérées avec le prévu, réaffectations interrompues, après la référence). EXT-D3 : aucun paramètre écrit ne porte un
 * nombre négatif, aucune ligne n'est créée. Reprise (relecture indépendante) : « Libérer » baisse l'enveloppe seule par défaut ; la baisse du
 * prévu de la ligne est facultative. Valeurs écrites à la main, données fictives.
 */
import { describe, expect, it } from 'vitest';
import {
  budgetDecisions,
  budgetLineTypes,
  budgetReportAmount,
  budgetVariances,
  envelopeRaiseOf,
  envelopeReleaseOf,
  plannedChangeOf,
  savingAmount,
  savingLineCandidates,
  type BudgetTrace,
} from '../../src/core/changes/report-budget';
import type { ImpactValue } from '../../src/core/changes/impacts';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { phasesMethod } from '../../src/core/methods/builtin';

const DEF = withRecommendedFinance(phasesMethod);
const SETUP = { types: budgetLineTypes(DEF, resolveFinanceConfig(DEF)) };
const v = (value: number): ImpactValue => ({ kind: 'value', value });
const line = (id: string, ref: string, fields: Record<string, unknown>, state = 'demande', typeKey = 'ligne_budgetaire', extra: Partial<Item> = {}) =>
  ({ id, projectId: 'p1', typeKey, ref, title: `Ligne ${ref}`, state, fields, rev: 3, deletedAt: null, ...extra }) as unknown as Item;

describe('montant d’une économie (même règle du signe que le report)', () => {
  it('économie approuvée de −500 : 500 ; décimale : 0,01 ; sinon null', () => {
    expect(savingAmount(true, v(-500))).toBe(500);
    expect(savingAmount(true, v(-0.01))).toBe(0.01);
    for (const c of [v(1000), v(0), { kind: 'empty' } as ImpactValue, { kind: 'unset' } as ImpactValue]) expect(savingAmount(true, c)).toBeNull();
    expect(savingAmount(false, v(-500))).toBeNull();
    // Une seule règle : `budgetReportAmount` dit « negative » exactement quand `savingAmount` donne un montant.
    for (const n of [-500, -0.01, 0, 0.01, 700]) expect(savingAmount(true, v(n)) !== null).toBe(budgetReportAmount(true, v(n)).ok === false && (budgetReportAmount(true, v(n)) as { status: string }).status === 'negative');
  });
});

describe('enveloppe libérée (D-290 : « libérer », baisse de l’enveloppe)', () => {
  it('11 000 − 500 → 10 500 ; jusqu’à 0 compris ; arrondi au centime', () => {
    expect(envelopeReleaseOf('enveloppe_budgetaire', 11000, 500)).toEqual({ kind: 'release', field: 'enveloppe_budgetaire', before: 11000, after: 10500 });
    expect(envelopeReleaseOf('enveloppe_budgetaire', 500, 500)).toEqual({ kind: 'release', field: 'enveloppe_budgetaire', before: 500, after: 0 });
    expect(envelopeReleaseOf('enveloppe_budgetaire', 0.3, 0.1)).toEqual({ kind: 'release', field: 'enveloppe_budgetaire', before: 0.3, after: 0.2 });
    expect(envelopeReleaseOf('enveloppe_budgetaire', 10.05, 0.02)).toMatchObject({ kind: 'release', after: 10.03 });
  });
  it('enveloppe inférieure à l’économie (300 < 500) : refusée, jamais négative', () => {
    expect(envelopeReleaseOf('enveloppe_budgetaire', 300, 500)).toEqual({ kind: 'insufficient', field: 'enveloppe_budgetaire', before: 300 });
    expect(envelopeReleaseOf('enveloppe_budgetaire', 0, 0.01)).toEqual({ kind: 'insufficient', field: 'enveloppe_budgetaire', before: 0 });
  });
  it('cas prudents communs au report : sans champ, champ vide (jamais 0 − montant); montant nul ou négatif : rien', () => {
    expect(envelopeReleaseOf(null, 11000, 500)).toEqual({ kind: 'no_field' });
    expect(envelopeReleaseOf(undefined, 11000, 500)).toEqual({ kind: 'no_field' });
    for (const x of [undefined, null, '', 'onze mille', Number.NaN, Number.POSITIVE_INFINITY]) expect(envelopeReleaseOf('enveloppe_budgetaire', x as never, 500)).toEqual({ kind: 'empty' });
    for (const n of [0, -500, Number.NaN]) expect(envelopeReleaseOf('enveloppe_budgetaire', 11000, n)).toEqual({ kind: 'nothing' });
  });
  it('EXT-D3 (garde existante) : la hausse du report garde ses résultats, aide prudente partagée comprise', () => {
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, 1000)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 10000, after: 11000 });
    expect(envelopeRaiseOf(null, 10000, 1000)).toEqual({ kind: 'no_field' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', null, 1000)).toEqual({ kind: 'empty' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, -500)).toEqual({ kind: 'nothing' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 0, 1000)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 0, after: 1000 });
  });
});

describe('lignes qui peuvent porter ou recevoir l’économie', () => {
  const ITEMS = [
    line('b1', 'B-1', { montant_prevu: 2000 }),
    line('b2', 'B-2', { montant_prevu: 300 }, 'commandee'),
    line('b3', 'B-3', { montant_prevu: 5000 }, 'annulee'),
    line('b4', 'B-4', {}),
    line('b5', 'B-5', { montant_prevu: null }),
    line('b6', 'B-6', { montant_prevu: '900' }),
    line('b7', 'B-7', { montant_prevu: 500 }),
    line('b8', 'B-8', { montant_prevu: 4000 }, 'demande', 'ligne_budgetaire', { deletedAt: '2026-12-01T00:00:00.000Z' }),
    line('c1', 'C-1', { impact_cout: -500 }, 'approuvee', 'changement'),
  ];

  it('types qui suivent le prévu, prévu numérique saisi, ligne non annulée ; source : prévu ≥ montant (500 compris)', () => {
    expect(savingLineCandidates(DEF, SETUP, ITEMS, 500)).toEqual([
      { id: 'b1', ref: 'B-1', title: 'Ligne B-1', typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', planned: 2000, rev: 3, available: 2000, canGive: true },
      { id: 'b2', ref: 'B-2', title: 'Ligne B-2', typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', planned: 300, rev: 3, available: 300, canGive: false },
      { id: 'b7', ref: 'B-7', title: 'Ligne B-7', typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', planned: 500, rev: 3, available: 500, canGive: true },
    ]);
  });

  it('prévu calculé (formule) : exclu ; budget sans type qui suit le prévu : aucune ligne', () => {
    const def: MethodDefinition = structuredClone(DEF);
    const type = def.objectTypes.find((t) => t.key === 'ligne_budgetaire')!;
    type.fields.find((f) => f.key === 'montant_prevu')!.formula = { op: 'coalesce', args: [{ field: 'montant_devis' }, { value: 0 }] } as never;
    expect(savingLineCandidates(def, SETUP, ITEMS, 500)).toEqual([]);
    expect(savingLineCandidates(DEF, { types: [] }, ITEMS, 500)).toEqual([]);
  });
});

describe('prévu changé d’une ligne (jamais négatif)', () => {
  it('2 000 − 500 → 1 500 ; 1 000 + 500 → 1 500 ; 500 − 500 → 0 ; centimes', () => {
    expect(plannedChangeOf({ planned: 2000 }, -500)).toEqual({ ok: true, before: 2000, after: 1500 });
    expect(plannedChangeOf({ planned: 1000 }, 500)).toEqual({ ok: true, before: 1000, after: 1500 });
    expect(plannedChangeOf({ planned: 500 }, -500)).toEqual({ ok: true, before: 500, after: 0 });
    expect(plannedChangeOf({ planned: 0.3 }, -0.1)).toEqual({ ok: true, before: 0.3, after: 0.2 });
  });
  it('après < 0 : refusé', () => {
    expect(plannedChangeOf({ planned: 300 }, -500)).toEqual({ ok: false, before: 300 });
    expect(plannedChangeOf({ planned: 0 }, -0.01)).toEqual({ ok: false, before: 0 });
  });
  it('réaffectation : la source baisse, la cible monte du même montant, le prévu total est inchangé', () => {
    const from = plannedChangeOf({ planned: 2000.1 }, -500.05);
    const to = plannedChangeOf({ planned: 1000.2 }, 500.05);
    expect(from.ok && to.ok).toBe(true);
    const cents = (n: number) => Math.round(n * 100);
    if (from.ok && to.ok) expect(cents(from.after) + cents(to.after)).toBe(cents(from.before) + cents(to.before));
  });
});

/* Effet posé des décisions (EXT-D5). */
const AT_REF = '2026-12-01T08:00:00.000Z';
const ROWS = [
  { id: 'c1', ref: 'C-1', title: 'Mobilier en plus', cost: v(1000) },
  { id: 'c2', ref: 'C-2', title: 'Marché renégocié', cost: v(-500) },
  { id: 'c3', ref: 'C-3', title: 'Remise fournisseur', cost: v(-200) },
  { id: 'c4', ref: 'C-4', title: 'Option retirée', cost: v(-300) },
  { id: 'c5', ref: 'C-5', title: 'Sur une ligne non lue', cost: v(-100) },
  { id: 'c6', ref: 'C-6', title: 'Hausse devenue économie', cost: v(-50) },
  { id: 'c7', ref: 'C-7', title: 'Enveloppe seule', cost: v(-400) },
  { id: 'c8', ref: 'C-8', title: 'Réaffectation interrompue', cost: v(-150) },
];
const REPORTED: Record<string, BudgetTrace[]> = { c1: [{ ref: 'B-2', at: '2026-12-02T09:00:00.000Z' }], c6: [{ ref: 'B-9', at: '2026-12-02T10:00:00.000Z' }] };
type Traces = { released: BudgetTrace[]; releasedPlanned: BudgetTrace[]; reallocated: BudgetTrace[]; reallocatedTo: BudgetTrace[] };
const none: Traces = { released: [], releasedPlanned: [], reallocated: [], reallocatedTo: [] };
const at = (ref: string, when: string) => [{ ref, at: when }];
const SAVINGS: Record<string, Traces> = {
  // Libérée, enveloppe et prévu de B-1 : deux traces (une par écriture).
  c2: { ...none, released: at('B-1', '2026-12-03T09:00:00.000Z'), releasedPlanned: at('B-1', '2026-12-03T09:00:01.000Z') },
  c3: { ...none, reallocated: at('B-1', '2026-12-04T09:00:00.000Z'), reallocatedTo: at('B-2', '2026-12-04T09:00:01.000Z') },
  c5: { ...none, released: at('ligne introuvable', '') },
  c6: { ...none, released: at('B-1', '2026-12-05T09:00:00.000Z') },
  // Libérée, enveloppe seule (choix par défaut) : ligne ancre de la trace, prévu inchangé.
  c7: { ...none, released: at('B-1', '2026-12-06T09:00:00.000Z') },
  // Réaffectation interrompue : la source a baissé, la cible n'a rien reçu (trace de ce qui a été écrit).
  c8: { ...none, reallocated: at('B-1', '2026-12-06T10:00:00.000Z') },
};
const DECISIONS = budgetDecisions(ROWS, (id) => REPORTED[id] ?? [], (id) => SAVINGS[id] ?? none);

describe('effet posé des décisions (libérée, réaffectée, à constater plus tard)', () => {
  it('libérée : ligne, date, prévu baissé ou non ; réaffectée : de, vers, date ; sans trace : « saving » ; élément non lu compté', () => {
    expect(DECISIONS.map((d) => [d.ref, d.amount, d.effect])).toEqual([
      ['C-1', 1000, { kind: 'reported', refs: ['B-2'], at: '2026-12-02T09:00:00.000Z' }],
      ['C-2', -500, { kind: 'released', refs: ['B-1'], at: '2026-12-03T09:00:00.000Z', planned: true }],
      ['C-3', -200, { kind: 'reallocated', from: ['B-1'], to: ['B-2'], at: '2026-12-04T09:00:00.000Z' }],
      ['C-4', -300, { kind: 'saving' }],
      ['C-5', -100, { kind: 'released', refs: ['ligne introuvable'], at: null, planned: false }],
      // Une trace du report (`changes.reported`) l'emporte toujours.
      ['C-6', -50, { kind: 'reported', refs: ['B-9'], at: '2026-12-02T10:00:00.000Z' }],
      ['C-7', -400, { kind: 'released', refs: ['B-1'], at: '2026-12-06T09:00:00.000Z', planned: false }],
      ['C-8', -150, { kind: 'reallocated', from: ['B-1'], to: [], at: '2026-12-06T10:00:00.000Z' }],
    ]);
  });
  it('sans le troisième paramètre : comme avant (l’économie reste « saving »)', () => {
    expect(budgetDecisions(ROWS, (id) => REPORTED[id] ?? []).map((d) => d.effect.kind)).toEqual(['reported', 'saving', 'saving', 'saving', 'saving', 'reported', 'saving', 'saving']);
  });
});

describe('part des décisions dans l’écart du prévu (EXT-D5, S19)', () => {
  const snap = (planned: number | null, envelope: number | null) => ({ planned, committed: null, actual: null, envelope: { value: envelope } });
  const two = (savingAt: string, traces: Partial<Traces>) =>
    budgetDecisions(
      [ROWS[0]!, ROWS[1]!],
      (id) => REPORTED[id] ?? [],
      (id) => (id === 'c2' ? { ...none, ...Object.fromEntries(Object.entries(traces).map(([k, refs]) => [k, refs!.map((t) => ({ ...t, at: savingAt }))])) } : none),
    );
  const RELEASED_PLANNED = { released: at('B-1', ''), releasedPlanned: at('B-1', '') };

  it('hausse +1 000 puis économie libérée −500 (enveloppe et prévu) après la référence : prévu 2 000 → 2 500, dont décisions +500, reste 0 ; enveloppe « — »', () => {
    const rows = budgetVariances({ baseline: snap(2000, 10000), current: snap(2500, 10500), currencyChanged: false }, AT_REF, two('2026-12-03T09:00:00.000Z', RELEASED_PLANNED));
    expect(rows).toEqual([
      { measure: 'planned', label: 'Prévu', initial: 2000, revised: 2500, delta: 500, byDecisions: 500, unexplained: 0 },
      { measure: 'envelope', label: 'Enveloppe', initial: 10000, revised: 10500, delta: 500, byDecisions: null, unexplained: null },
    ]);
  });
  it('économie libérée sur l’enveloppe seule (défaut) : le prévu ne bouge pas, 0 dans la part des décisions', () => {
    const rows = budgetVariances({ baseline: snap(2000, 10000), current: snap(3000, 10500), currencyChanged: false }, AT_REF, two('2026-12-03T09:00:00.000Z', { released: at('B-1', '') }));
    expect(rows[0]).toMatchObject({ delta: 1000, byDecisions: 1000, unexplained: 0 });
    expect(rows[1]).toMatchObject({ measure: 'envelope', delta: 500, byDecisions: null });
  });
  it('économie libérée avant la référence : déjà dans l’initial, non comptée', () => {
    const rows = budgetVariances({ baseline: snap(2000, 10000), current: snap(3000, 11000), currencyChanged: false }, AT_REF, two('2026-11-30T09:00:00.000Z', RELEASED_PLANNED));
    expect(rows[0]).toMatchObject({ delta: 1000, byDecisions: 1000, unexplained: 0 });
  });
  it('économie réaffectée : 0 (prévu total inchangé) ; réaffectation interrompue (source seule) : −500', () => {
    const full = budgetVariances({ baseline: snap(2000, 10000), current: snap(3000, 11000), currencyChanged: false }, AT_REF, two('2026-12-03T09:00:00.000Z', { reallocated: at('B-1', ''), reallocatedTo: at('B-2', '') }));
    expect(full[0]).toMatchObject({ delta: 1000, byDecisions: 1000, unexplained: 0 });
    const cut = budgetVariances({ baseline: snap(2000, 10000), current: snap(2500, 11000), currencyChanged: false }, AT_REF, two('2026-12-03T09:00:00.000Z', { reallocated: at('B-1', '') }));
    expect(cut[0]).toMatchObject({ delta: 500, byDecisions: 500, unexplained: 0 });
  });
  /* Relecture d'ensemble, registres-12 : une ligne créée par un report puis supprimée donnait « +4 000 € » par décision et « −4 000 € » sans décision. */
  it('ligne supprimée : son effet ne compte plus, et la date retenue est celle d’une ligne encore là', () => {
    const gone = (ref: string, when = '2026-12-03T09:00:00.000Z') => ({ ref, at: when, gone: true });
    const of = (reported: BudgetTrace[], saving: Partial<Traces> = {}) => budgetDecisions([ROWS[0]!, ROWS[1]!], (id) => (id === 'c1' ? reported : []), (id) => (id === 'c2' ? { ...none, ...saving } : none));
    const planned = (revised: number, d: ReturnType<typeof of>) => budgetVariances({ baseline: snap(2000, null), current: snap(revised, null), currencyChanged: false }, AT_REF, d)[0];
    expect(planned(2000, of([gone('B-2')]))).toMatchObject({ delta: 0, byDecisions: 0, unexplained: 0 });
    // Reportée deux fois, une ligne supprimée : l'autre compte, à sa date.
    const twice = of([gone('B-2', '2026-11-20T09:00:00.000Z'), ...at('B-3', '2026-12-02T09:00:00.000Z')]);
    expect(twice[0]!.effect).toEqual({ kind: 'reported', refs: ['B-2', 'B-3'], at: '2026-12-02T09:00:00.000Z' });
    expect(planned(3000, twice)).toMatchObject({ delta: 1000, byDecisions: 1000, unexplained: 0 });
    // Économie libérée avec le prévu, ligne supprimée ensuite : toute la baisse vient de la suppression.
    expect(planned(0, of([], { released: [gone('B-1')], releasedPlanned: [gone('B-1')] }))).toMatchObject({ delta: -2000, byDecisions: 0, unexplained: -2000 });
    // Réaffectée, source supprimée ensuite : reste la hausse de l'autre ligne.
    expect(planned(500, of([], { reallocated: [gone('B-1')], reallocatedTo: at('B-2', '2026-12-03T09:00:01.000Z') }))).toMatchObject({ delta: -1500, byDecisions: 500, unexplained: -2000 });
  });
  it('à constater plus tard : 0 ; montants décimaux au centime', () => {
    const d = budgetDecisions([{ id: 'c9', ref: 'C-9', title: 'x', cost: v(-0.3) }], () => [], () => ({ ...none, released: at('B-1', '2026-12-03T09:00:00.000Z'), releasedPlanned: at('B-1', '2026-12-03T09:00:00.000Z') }));
    expect(budgetVariances({ baseline: snap(0.3, null), current: snap(0, null), currencyChanged: false }, AT_REF, d)[0]).toMatchObject({ delta: -0.3, byDecisions: -0.3, unexplained: 0 });
    const later = budgetDecisions([{ id: 'c9', ref: 'C-9', title: 'x', cost: v(-0.3) }], () => [], () => none);
    expect(budgetVariances({ baseline: snap(0.3, null), current: snap(0.3, null), currencyChanged: false }, AT_REF, later)[0]).toMatchObject({ delta: 0, byDecisions: 0, unexplained: 0 });
  });
});

/* EXT-D3 sur le vrai code de l'écran (`report-budget.ts` de l'interface, chargé à l'exécution : pas de types du DOM ici). */
const RUNTIME = '../../src/renderer/features/changes/report-budget';
type AnyFn = (...a: never[]) => unknown;
const SAVING_ROW = { id: 'c2', ref: 'C-2', title: 'Marché renégocié', typeKey: 'changement', state: 'approuvee', status: 'approved', delay: { kind: 'unset' }, cost: v(-500) };

describe('EXT-D3 : aucun nombre négatif écrit, aucune ligne créée', () => {
  it('libérer (enveloppe seule, puis avec le prévu) et réaffecter : paramètres envoyés tous ≥ 0 ; ni items.create ni recette ; montants hors bornes refusés', async () => {
    const B = (await import(RUNTIME)) as Record<string, AnyFn>;
    const ITEMS = [line('b1', 'B-1', { montant_prevu: 2000 }), line('b2', 'B-2', { montant_prevu: 1000 })];
    const preview = B.savingPreviewOf!(DEF as never, SAVING_ROW as never, ITEMS as never, { value: 11000, rev: 7 } as never) as { lines: { id: string }[] };
    const sent: { method: string; params: unknown }[] = [];
    const fake = async (method: string, params: unknown) => {
      sent.push({ method, params });
      if (method === 'links.create') return { id: `l${sent.length}` };
      return { id: (params as { id?: string }).id, rev: 9, ref: 'B-1', fields: {} };
    };
    for (const [choice, src, dst, lower] of [['release', 'b1', '', false], ['release', 'b1', '', true], ['reallocate', 'b1', 'b2', false]] as const) {
      const w = B.savingWriteOf!('p1' as never, preview as never, choice as never, src as never, dst as never, lower as never) as { ok: boolean; write: unknown };
      expect(w.ok).toBe(true);
      await B.applySavingEffect!(fake as never, w.write as never);
    }
    const numbers = (x: unknown): number[] => (typeof x === 'number' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(numbers) : []);
    expect(sent.length).toBeGreaterThan(0);
    for (const s of sent) for (const n of numbers(s.params)) expect(n, `${s.method} ${JSON.stringify(s.params)}`).toBeGreaterThanOrEqual(0);
    expect(sent.map((s) => s.method).filter((m) => !['projects.update', 'items.update', 'links.create'].includes(m))).toEqual([]);
    // Montant plus grand que la ligne ou que l'enveloppe : aucune écriture possible.
    const big = B.savingPreviewOf!(DEF as never, { ...SAVING_ROW, cost: v(-2500) } as never, ITEMS as never, { value: 2400, rev: 7 } as never) as { lines: { canGive: boolean }[]; envelope: { kind: string } };
    expect(big.lines.every((l) => !l.canGive)).toBe(true);
    expect(big.envelope.kind).toBe('insufficient');
    for (const choice of ['release', 'reallocate']) expect((B.savingWriteOf!('p1' as never, big as never, choice as never, 'b1' as never, 'b2' as never, true as never) as { ok: boolean }).ok).toBe(false);
  });

  it('deux lignes, la source choisie n’a pas assez de prévu (300 < 500) : réaffecter et libérer avec le prévu refusés, rien d’écrit ; libérer l’enveloppe seule reste possible', async () => {
    const B = (await import(RUNTIME)) as Record<string, AnyFn>;
    const ITEMS = [line('b1', 'B-1', { montant_prevu: 2000 }), line('b2', 'B-2', { montant_prevu: 300 })];
    const p = B.savingPreviewOf!(DEF as never, SAVING_ROW as never, ITEMS as never, { value: 11000, rev: 7 } as never);
    const write = (choice: string, src: string, dst: string, lower: boolean) => B.savingWriteOf!('p1' as never, p as never, choice as never, src as never, dst as never, lower as never) as { ok: boolean; why?: string };
    expect(write('reallocate', 'b2', 'b1', false)).toEqual({ ok: false, why: 'Le prévu de B-2 est inférieur à l’économie : il deviendrait négatif.' });
    expect(write('release', 'b2', '', true)).toEqual({ ok: false, why: 'Le prévu de B-2 est inférieur à l’économie : il deviendrait négatif.' });
    expect(write('release', 'b2', '', false).ok).toBe(true);
    expect(write('reallocate', 'b1', 'b2', false).ok).toBe(true);
  });
});
