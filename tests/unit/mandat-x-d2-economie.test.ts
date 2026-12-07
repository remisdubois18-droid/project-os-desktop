/**
 * Mandat D-288, tranche x-d2 (EXT-D2, EXT-D5, S19, EXT-D3 ; décision D-290, Q10) — règles pures de l'effet d'une économie approuvée
 * (`src/core/changes/report-budget.ts`) : montant de l'économie (même règle du signe que le report), enveloppe libérée et ses cas prudents
 * (jamais négative), lignes qui peuvent porter ou recevoir l'économie, prévu changé (jamais négatif), réaffectation à prévu total
 * inchangé, effet posé des décisions (libérée, réaffectée, à constater plus tard par défaut ; une trace du report l'emporte) et part des
 * décisions dans l'écart du prévu (hausses reportées − économies libérées après la référence). EXT-D3 : aucun paramètre écrit ne porte un
 * nombre négatif, aucune ligne n'est créée. Valeurs écrites à la main, données fictives.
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
    expect(envelopeReleaseOf('enveloppe_budgetaire', 11000, 500, true)).toEqual({ kind: 'release', field: 'enveloppe_budgetaire', before: 11000, after: 10500 });
    expect(envelopeReleaseOf('enveloppe_budgetaire', 500, 500, true)).toEqual({ kind: 'release', field: 'enveloppe_budgetaire', before: 500, after: 0 });
    expect(envelopeReleaseOf('enveloppe_budgetaire', 0.3, 0.1, true)).toEqual({ kind: 'release', field: 'enveloppe_budgetaire', before: 0.3, after: 0.2 });
    expect(envelopeReleaseOf('enveloppe_budgetaire', 10.05, 0.02, true)).toMatchObject({ kind: 'release', after: 10.03 });
  });
  it('enveloppe inférieure à l’économie (300 < 500) : refusée, jamais négative', () => {
    expect(envelopeReleaseOf('enveloppe_budgetaire', 300, 500, true)).toEqual({ kind: 'insufficient', field: 'enveloppe_budgetaire', before: 300 });
    expect(envelopeReleaseOf('enveloppe_budgetaire', 0, 0.01, true)).toEqual({ kind: 'insufficient', field: 'enveloppe_budgetaire', before: 0 });
  });
  it('cas prudents communs au report : sans champ, champ vide (jamais 0 − montant), sans projects.update ; montant nul ou négatif : rien', () => {
    expect(envelopeReleaseOf(null, 11000, 500, true)).toEqual({ kind: 'no_field' });
    expect(envelopeReleaseOf(undefined, 11000, 500, true)).toEqual({ kind: 'no_field' });
    for (const x of [undefined, null, '', 'onze mille', Number.NaN, Number.POSITIVE_INFINITY]) expect(envelopeReleaseOf('enveloppe_budgetaire', x as never, 500, true)).toEqual({ kind: 'empty' });
    expect(envelopeReleaseOf('enveloppe_budgetaire', 11000, 500, false)).toEqual({ kind: 'no_right' });
    for (const n of [0, -500, Number.NaN]) expect(envelopeReleaseOf('enveloppe_budgetaire', 11000, n, true)).toEqual({ kind: 'nothing' });
  });
  it('EXT-D3 (garde existante) : la hausse du report garde ses résultats, aide prudente partagée comprise', () => {
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, 1000, true)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 10000, after: 11000 });
    expect(envelopeRaiseOf(null, 10000, 1000, true)).toEqual({ kind: 'no_field' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', null, 1000, true)).toEqual({ kind: 'empty' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, 1000, false)).toEqual({ kind: 'no_right' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, -500, true)).toEqual({ kind: 'nothing' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 0, 1000, true)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 0, after: 1000 });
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
      { id: 'b1', ref: 'B-1', title: 'Ligne B-1', typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', planned: 2000, rev: 3, canGive: true },
      { id: 'b2', ref: 'B-2', title: 'Ligne B-2', typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', planned: 300, rev: 3, canGive: false },
      { id: 'b7', ref: 'B-7', title: 'Ligne B-7', typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', planned: 500, rev: 3, canGive: true },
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
];
const REPORTED: Record<string, BudgetTrace[]> = { c1: [{ ref: 'B-2', at: '2026-12-02T09:00:00.000Z' }], c6: [{ ref: 'B-9', at: '2026-12-02T10:00:00.000Z' }] };
const none = { released: [], reallocated: [], reallocatedTo: [] };
const SAVINGS: Record<string, { released: BudgetTrace[]; reallocated: BudgetTrace[]; reallocatedTo: BudgetTrace[] }> = {
  c2: { ...none, released: [{ ref: 'B-1', at: '2026-12-03T09:00:00.000Z' }] },
  c3: { ...none, reallocated: [{ ref: 'B-1', at: '2026-12-04T09:00:00.000Z' }], reallocatedTo: [{ ref: 'B-2', at: '2026-12-04T09:00:01.000Z' }] },
  c5: { ...none, released: [{ ref: '(élément non lu)', at: '' }] },
  c6: { ...none, released: [{ ref: 'B-1', at: '2026-12-05T09:00:00.000Z' }] },
};
const DECISIONS = budgetDecisions(ROWS, (id) => REPORTED[id] ?? [], (id) => SAVINGS[id] ?? none);

describe('effet posé des décisions (libérée, réaffectée, à constater plus tard)', () => {
  it('libérée : ligne et date ; réaffectée : de, vers, date ; sans trace : « saving » (à constater plus tard) ; élément non lu compté', () => {
    expect(DECISIONS.map((d) => [d.ref, d.amount, d.effect])).toEqual([
      ['C-1', 1000, { kind: 'reported', refs: ['B-2'], at: '2026-12-02T09:00:00.000Z' }],
      ['C-2', -500, { kind: 'released', refs: ['B-1'], at: '2026-12-03T09:00:00.000Z' }],
      ['C-3', -200, { kind: 'reallocated', from: ['B-1'], to: ['B-2'], at: '2026-12-04T09:00:00.000Z' }],
      ['C-4', -300, { kind: 'saving' }],
      ['C-5', -100, { kind: 'released', refs: ['(élément non lu)'], at: null }],
      // Une trace du report (`changes.reported`) l'emporte toujours.
      ['C-6', -50, { kind: 'reported', refs: ['B-9'], at: '2026-12-02T10:00:00.000Z' }],
    ]);
  });
  it('sans le troisième paramètre : comme avant (l’économie reste « saving »)', () => {
    expect(budgetDecisions(ROWS, (id) => REPORTED[id] ?? []).map((d) => d.effect.kind)).toEqual(['reported', 'saving', 'saving', 'saving', 'saving', 'reported']);
  });
});

describe('part des décisions dans l’écart du prévu (EXT-D5, S19)', () => {
  const snap = (planned: number | null, envelope: number | null) => ({ planned, committed: null, actual: null, envelope: { value: envelope } });
  const two = (savingAt: string, kind: 'released' | 'reallocated') =>
    budgetDecisions(
      [ROWS[0]!, ROWS[1]!],
      (id) => REPORTED[id] ?? [],
      (id) => (id === 'c2' ? (kind === 'released' ? { ...none, released: [{ ref: 'B-1', at: savingAt }] } : { ...none, reallocated: [{ ref: 'B-1', at: savingAt }], reallocatedTo: [{ ref: 'B-2', at: savingAt }] }) : none),
    );

  it('hausse +1 000 puis économie libérée −500 après la référence : prévu 2 000 → 2 500, dont décisions +500, reste 0 ; enveloppe « — »', () => {
    const rows = budgetVariances({ baseline: snap(2000, 10000), current: snap(2500, 10500), currencyChanged: false }, AT_REF, two('2026-12-03T09:00:00.000Z', 'released'));
    expect(rows).toEqual([
      { measure: 'planned', label: 'Prévu', initial: 2000, revised: 2500, delta: 500, byDecisions: 500, unexplained: 0 },
      { measure: 'envelope', label: 'Enveloppe', initial: 10000, revised: 10500, delta: 500, byDecisions: null, unexplained: null },
    ]);
  });
  it('économie libérée avant la référence : déjà dans l’initial, non comptée', () => {
    const rows = budgetVariances({ baseline: snap(2000, 10000), current: snap(3000, 11000), currencyChanged: false }, AT_REF, two('2026-11-30T09:00:00.000Z', 'released'));
    expect(rows[0]).toMatchObject({ delta: 1000, byDecisions: 1000, unexplained: 0 });
  });
  it('économie réaffectée : 0 dans la part des décisions (prévu total inchangé)', () => {
    const rows = budgetVariances({ baseline: snap(2000, 10000), current: snap(3000, 11000), currencyChanged: false }, AT_REF, two('2026-12-03T09:00:00.000Z', 'reallocated'));
    expect(rows[0]).toMatchObject({ delta: 1000, byDecisions: 1000, unexplained: 0 });
  });
  it('à constater plus tard : 0 ; montants décimaux au centime', () => {
    const d = budgetDecisions([{ id: 'c9', ref: 'C-9', title: 'x', cost: v(-0.3) }], () => [], () => ({ ...none, released: [{ ref: 'B-1', at: '2026-12-03T09:00:00.000Z' }] }));
    expect(budgetVariances({ baseline: snap(0.3, null), current: snap(0, null), currencyChanged: false }, AT_REF, d)[0]).toMatchObject({ delta: -0.3, byDecisions: -0.3, unexplained: 0 });
    const later = budgetDecisions([{ id: 'c9', ref: 'C-9', title: 'x', cost: v(-0.3) }], () => [], () => none);
    expect(budgetVariances({ baseline: snap(0.3, null), current: snap(0.3, null), currencyChanged: false }, AT_REF, later)[0]).toMatchObject({ delta: 0, byDecisions: 0, unexplained: 0 });
  });
});

/* EXT-D3 sur le vrai code de l'écran (`report-budget.ts` de l'interface, chargé à l'exécution : pas de types du DOM ici). */
const RUNTIME = '../../src/renderer/features/changes/report-budget';
type AnyFn = (...a: never[]) => unknown;

describe('EXT-D3 : aucun nombre négatif écrit, aucune ligne créée', () => {
  it('libérer et réaffecter : paramètres envoyés tous ≥ 0 ; ni items.create ni recette ; montants hors bornes refusés', async () => {
    const B = (await import(RUNTIME)) as Record<string, AnyFn>;
    const ITEMS = [line('b1', 'B-1', { montant_prevu: 2000 }), line('b2', 'B-2', { montant_prevu: 1000 })];
    const row = { id: 'c2', ref: 'C-2', title: 'Marché renégocié', typeKey: 'changement', state: 'approuvee', status: 'approved', delay: { kind: 'unset' }, cost: v(-500) };
    const preview = B.savingPreviewOf!(DEF as never, row as never, ITEMS as never, { value: 11000, rev: 7, canRelease: true } as never) as { lines: { id: string }[] };
    const sent: { method: string; params: unknown }[] = [];
    const fake = async (method: string, params: unknown) => {
      sent.push({ method, params });
      if (method === 'links.create') return { id: `l${sent.length}` };
      return { id: (params as { id?: string }).id, rev: 9, ref: 'B-1', fields: {} };
    };
    for (const [choice, src, dst] of [['release', 'b1', ''], ['reallocate', 'b1', 'b2']] as const) {
      const w = B.savingWriteOf!('p1' as never, preview as never, choice as never, src as never, dst as never) as { ok: boolean; write: unknown };
      expect(w.ok).toBe(true);
      await B.applySavingEffect!(fake as never, w.write as never);
    }
    const numbers = (x: unknown): number[] => (typeof x === 'number' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(numbers) : []);
    expect(sent.length).toBeGreaterThan(0);
    for (const s of sent) for (const n of numbers(s.params)) expect(n, `${s.method} ${JSON.stringify(s.params)}`).toBeGreaterThanOrEqual(0);
    expect(sent.map((s) => s.method).filter((m) => !['projects.update', 'items.update', 'links.create'].includes(m))).toEqual([]);
    // Montant plus grand que la ligne ou que l'enveloppe : aucune écriture possible.
    const big = B.savingPreviewOf!(DEF as never, { ...row, cost: v(-2500) } as never, ITEMS as never, { value: 2400, rev: 7, canRelease: true } as never) as { lines: { canGive: boolean }[]; envelope: { kind: string } };
    expect(big.lines.every((l) => !l.canGive)).toBe(true);
    expect(big.envelope.kind).toBe('insufficient');
    for (const choice of ['release', 'reallocate']) expect((B.savingWriteOf!('p1' as never, big as never, choice as never, 'b1' as never, 'b2' as never) as { ok: boolean }).ok).toBe(false);
  });
});
