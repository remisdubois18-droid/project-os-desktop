/**
 * BAO-15, étape 4 — règles pures du report d'une demande approuvée au budget (`src/core/changes/report-budget.ts`) : montant reporté (impact sur le
 * coût positif d'une demande approuvée, sinon une raison), types de ligne qui suivent le prévu, champs demandés à la personne, ligne nouvelle
 * (titre « Changement <réf.> : <titre> », prévu = impact, aucun autre montant, aucune date inventée) ; relance 1 (D-274, réponse 14) : l'enveloppe
 * relevée du même montant, et ses cas prudents. Valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import {
  budgetDecisions,
  budgetLineParams,
  budgetLineTitle,
  budgetLineTypes,
  budgetReportAmount,
  budgetVariances,
  envelopeRaiseOf,
  missingAsked,
  type BudgetLineType,
} from '../../src/core/changes/report-budget';
import { envelopeAlreadyMoved, traceAfter, type EnvelopeMove } from '../../src/core/changes/envelope-history';
import type { ImpactValue } from '../../src/core/changes/impacts';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import type { FinanceConfigState } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
// Méthode par phases 1.6.0 : sans les types d'achat (la 1.7.0 de D-352 a déjà un type « Commande »).
import { phasesMethod_1_6_0 as phasesMethod } from '../../src/core/methods/builtin';

const DEF = withRecommendedFinance(phasesMethod);
const FIN = resolveFinanceConfig(DEF);

/** Variante : nature et date de commande obligatoires, et un second type budgétaire sans prévu (commandé seulement). */
function variant(): { def: MethodDefinition; fin: FinanceConfigState } {
  const def: MethodDefinition = structuredClone(DEF);
  const line = def.objectTypes.find((t) => t.key === 'ligne_budgetaire')!;
  for (const f of line.fields) if (f.key === 'nature' || f.key === 'date_commande' || f.key === 'reste_a_engager') f.required = true;
  def.objectTypes.push({ ...structuredClone(line), key: 'commande', label: 'Commande', pluralLabel: 'Commandes', refPrefix: 'K' });
  def.objectTypes.push({ ...structuredClone(line), key: 'provision', label: 'Provision', pluralLabel: 'Provisions', refPrefix: 'V' });
  const budget = (def.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget;
  budget.types.push({ typeKey: 'commande', committedField: 'montant_engage' });
  budget.types.push({ typeKey: 'provision', plannedField: 'montant_prevu' });
  return { def, fin: resolveFinanceConfig(def) };
}

describe('montant reporté au budget', () => {
  it('demande approuvée à impact positif : le montant, décimal compris', () => {
    expect(budgetReportAmount(true, { kind: 'value', value: 1000 })).toEqual({ ok: true, amount: 1000 });
    expect(budgetReportAmount(true, { kind: 'value', value: 250.5 })).toEqual({ ok: true, amount: 250.5 });
  });
  it('rien n’est reporté : non approuvée, non réglé, non chiffré, nul, négatif (économie)', () => {
    expect(budgetReportAmount(false, { kind: 'value', value: 1000 })).toEqual({ ok: false, status: 'not_approved' });
    expect(budgetReportAmount(true, { kind: 'unset' })).toEqual({ ok: false, status: 'unset' });
    expect(budgetReportAmount(true, { kind: 'empty' })).toEqual({ ok: false, status: 'unrated' });
    expect(budgetReportAmount(true, { kind: 'value', value: 0 })).toEqual({ ok: false, status: 'zero' });
    expect(budgetReportAmount(true, { kind: 'value', value: -500 })).toEqual({ ok: false, status: 'negative' });
  });
});

describe('types de ligne du report', () => {
  it('le seul type de la configuration recommandée, avec son champ du prévu ; aucun champ demandé', () => {
    expect(budgetLineTypes(DEF, FIN)).toEqual([{ typeKey: 'ligne_budgetaire', label: 'Ligne budgétaire', plannedField: 'montant_prevu', asked: [] }]);
  });
  it('sans budget configuré, ou budget invalide : aucun type', () => {
    expect(budgetLineTypes(phasesMethod, resolveFinanceConfig(phasesMethod))).toEqual([]);
    expect(budgetLineTypes(DEF, { config: null, source: 'method', issues: [{ path: 'modules.finance', message: 'x' }] })).toEqual([]);
  });
  it('type sans prévu écarté ; champs obligatoires demandés (sauf le prévu et les champs calculés)', () => {
    const { def, fin } = variant();
    const types = budgetLineTypes(def, fin);
    expect(types.map((t) => t.typeKey)).toEqual(['ligne_budgetaire', 'provision']);
    expect(types[0]!.asked.map((f) => f.key)).toEqual(['nature', 'date_commande']);
  });
});

describe('ligne nouvelle', () => {
  const type: BudgetLineType = { typeKey: 'ligne_budgetaire', label: 'Ligne budgétaire', plannedField: 'montant_prevu', asked: [] };
  it('titre « Changement <réf.> : <titre> », borné à 500 caractères', () => {
    expect(budgetLineTitle({ ref: 'C-3', title: 'Sol instable' })).toBe('Changement C-3 : Sol instable');
    expect(budgetLineTitle({ ref: 'C-3', title: 'x'.repeat(600) })).toHaveLength(500);
  });
  it('prévu = impact ; aucun autre montant ; aucune date ; réponses hors des champs demandés ignorées', () => {
    expect(budgetLineParams('p1', { ref: 'C-3', title: 'Sol instable' }, type, 1000, { montant_engage: 1000, date_commande: '2031-01-01' })).toEqual({
      projectId: 'p1',
      typeKey: 'ligne_budgetaire',
      title: 'Changement C-3 : Sol instable',
      fields: { montant_prevu: 1000 },
    });
  });
  it('champs demandés : repris de la réponse, manquants nommés', () => {
    const { def, fin } = variant();
    const t = budgetLineTypes(def, fin)[0]!;
    expect(missingAsked(t, { nature: 'investissement' }).map((f) => f.key)).toEqual(['date_commande']);
    expect(missingAsked(t, { nature: 'investissement', date_commande: '' }).map((f) => f.key)).toEqual(['date_commande']);
    expect(missingAsked(t, { nature: 'investissement', date_commande: '2031-01-05' })).toEqual([]);
    expect(budgetLineParams('p1', { ref: 'C-3', title: 'T' }, t, 40, { nature: 'investissement', date_commande: '2031-01-05', montant_realise: 40 }).fields).toEqual({
      montant_prevu: 40,
      nature: 'investissement',
      date_commande: '2031-01-05',
    });
  });
});

describe('enveloppe relevée avec le report (relance 1, D-274 réponse 14)', () => {
  it('enveloppe 10 000, impact 1 000 : 10 000 → 11 000 ; montant décimal arrondi au centime', () => {
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, 1000)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 10000, after: 11000 });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 0.1, 0.2)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 0.1, after: 0.3 });
  });
  it('sans champ d’enveloppe dans la méthode : rien à relever', () => {
    expect(envelopeRaiseOf(null, 10000, 1000)).toEqual({ kind: 'no_field' });
  });
  it('champ vide (ou non numérique) : jamais 0 + impact', () => {
    for (const v of [undefined, null, '', 'dix mille', Number.NaN]) expect(envelopeRaiseOf('enveloppe_budgetaire', v as never, 1000)).toEqual({ kind: 'empty' });
  });
  it('enveloppe saisie à 0 : relevée (0 est une valeur saisie)', () => {
    expect(envelopeRaiseOf('enveloppe_budgetaire', 0, 1000)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 0, after: 1000 });
  });
  it('impact nul ou négatif : rien, enveloppe comprise', () => {
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, -500)).toEqual({ kind: 'nothing' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, 0)).toEqual({ kind: 'nothing' });
  });
});

/* Mandat D-288, tranche x-d (EXT-D5, EXT-D3, S19) — décisions approuvées et leur effet posé ; écarts initial / révisé expliqués. */
const v = (value: number): ImpactValue => ({ kind: 'value', value });
const ROWS = [
  { id: 'c1', ref: 'C-1', title: 'Mobilier en plus', cost: v(1000) },
  { id: 'c2', ref: 'C-2', title: 'Marché renégocié', cost: v(-500) },
  { id: 'c3', ref: 'C-3', title: 'Grue', cost: v(300) },
  { id: 'c4', ref: 'C-4', title: 'Non chiffrée', cost: { kind: 'empty' } as ImpactValue },
  { id: 'c5', ref: 'C-5', title: 'Nulle', cost: v(0) },
];
const AT_REF = '2026-12-01T08:00:00.000Z';
const traces: Record<string, { ref: string; at: string }[]> = { c1: [{ ref: 'B-2', at: '2026-12-02T09:00:00.000Z' }] };
const DECISIONS = budgetDecisions(ROWS, (id) => traces[id] ?? []);

describe('décisions approuvées et effet posé (EXT-D5)', () => {
  it('hausse reportée : lignes et date de la trace ; économie : aucun effet ; hausse non reportée ; sans montant', () => {
    expect(DECISIONS.map((d) => [d.ref, d.amount, d.effect])).toEqual([
      ['C-1', 1000, { kind: 'reported', refs: ['B-2'], at: '2026-12-02T09:00:00.000Z' }],
      ['C-2', -500, { kind: 'saving' }],
      ['C-3', 300, { kind: 'not_reported' }],
      ['C-4', null, { kind: 'no_amount', status: 'unrated' }],
      ['C-5', 0, { kind: 'no_amount', status: 'zero' }],
    ]);
  });
  it('EXT-D3 : une économie n’a jamais de montant reportable, ni de hausse d’enveloppe (garde « aucun négatif »)', () => {
    expect(budgetReportAmount(true, v(-500))).toEqual({ ok: false, status: 'negative' });
    expect(budgetReportAmount(true, v(-0.01))).toEqual({ ok: false, status: 'negative' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, -500)).toEqual({ kind: 'nothing' });
    expect(DECISIONS.find((d) => d.ref === 'C-2')!.effect.kind).toBe('saving');
  });
  it('une trace existante est dite, même pour un montant devenu négatif (ce qui est posé est montré)', () => {
    const [d] = budgetDecisions([{ id: 'x', ref: 'C-9', title: 'Changée depuis', cost: v(-10) }], () => [{ ref: 'B-7', at: '' }]);
    expect(d!.effect).toEqual({ kind: 'reported', refs: ['B-7'], at: null });
  });
});

describe('écarts initial / révisé expliqués par les décisions (EXT-D5, S19)', () => {
  const snap = (planned: number | null, envelope: number | null, committed: number | null, actual: number | null) => ({ currency: '€', planned, committed, actual, envelope: { label: 'Enveloppe', value: envelope } });
  it('prévu 2 000 → 3 000 : écart +1 000, dont +1 000 reporté après la référence, reste 0 ; enveloppe et réalisé sans attribution', () => {
    const rows = budgetVariances({ baseline: snap(2000, 10000, null, 0), current: snap(3000, 11000, 1500, 1200), currencyChanged: false }, AT_REF, DECISIONS);
    expect(rows).toEqual([
      { measure: 'planned', label: 'Prévu', initial: 2000, revised: 3000, delta: 1000, byDecisions: 1000, unexplained: 0 },
      { measure: 'envelope', label: 'Enveloppe', initial: 10000, revised: 11000, delta: 1000, byDecisions: null, unexplained: null },
      { measure: 'committed', label: 'Engagé', initial: null, revised: 1500, delta: null, byDecisions: null, unexplained: null },
      { measure: 'actual', label: 'Réalisé', initial: 0, revised: 1200, delta: 1200, byDecisions: null, unexplained: null },
    ]);
  });
  it('report antérieur à la référence : déjà dans l’initial, jamais compté deux fois ; modification à la main : reste sans décision', () => {
    const rows = budgetVariances({ baseline: snap(3000, 11000, null, null), current: snap(3250.5, 11000, null, null), currencyChanged: false }, '2026-12-03T00:00:00.000Z', DECISIONS);
    expect(rows[0]).toEqual({ measure: 'planned', label: 'Prévu', initial: 3000, revised: 3250.5, delta: 250.5, byDecisions: 0, unexplained: 250.5 });
  });
  it('l’économie approuvée n’explique aucun écart (aucun effet posé) ; devise changée : aucun écart calculé', () => {
    const rows = budgetVariances({ baseline: snap(2000, null, null, null), current: snap(2000, null, null, null), currencyChanged: false }, '2026-12-03T00:00:00.000Z', DECISIONS);
    expect(rows).toEqual([{ measure: 'planned', label: 'Prévu', initial: 2000, revised: 2000, delta: 0, byDecisions: 0, unexplained: 0 }]);
    const changed = budgetVariances({ baseline: snap(2000, null, null, null), current: snap(3000, null, null, null), currencyChanged: true }, AT_REF, DECISIONS);
    expect(changed[0]).toMatchObject({ delta: null, byDecisions: null, unexplained: null });
  });
});

describe('liste dépendante obligatoire (D-595)', () => {
  it('la liste dont elle dépend est demandée aussi', () => {
    const def = structuredClone(DEF);
    def.objectTypes.find((t) => t.key === 'ligne_budgetaire')!.fields.push(
      { key: 'famille', label: 'Famille', type: 'enum', options: [{ key: 'a', label: 'A' }] },
      { key: 'poste', label: 'Poste', type: 'enum', required: true, optionsFrom: 'famille', options: [{ key: 'x', label: 'X', parents: ['a'] }] },
    );
    expect(budgetLineTypes(def, FIN)[0]!.asked.map((f) => f.key)).toEqual(['famille', 'poste']);
  });
});

/* Relecture d'ensemble, registres-12 : la suppression définitive d'une ligne efface la trace, jamais la hausse de l'enveloppe. */
describe('enveloppe déjà relevée, lue de l’historique', () => {
  const KINDS = new Set(['changes.reported']);
  const ev = (seq: number, entityKind: string, action: string, data: unknown = null, entityId = `e${seq}`) => ({ seq, entityKind, entityId, action, changes: [], data }) as unknown as HistoryEvent;
  const trace = (fromId: string, kind = 'changes.reported') => ({ fromId, toId: 'b1', kind });

  it('la trace suit la hausse, après la seule ligne créée ; un autre geste ne compte pas', () => {
    expect(traceAfter([ev(3, 'link', 'created', trace('c1')), ev(2, 'item', 'created')], 1, KINDS)).toEqual({ id: 'c1' });
    expect(traceAfter([ev(2, 'item', 'created', { purged: 'x' }), ev(3, 'link', 'created', { purged: 'x' })], 1, KINDS)).toBe('erased');
    // Hausse à la main, puis un élément repoussé par un report au planning, une autre fiche du projet, ou un autre lien.
    expect(traceAfter([ev(2, 'item', 'updated'), ev(3, 'link', 'created', trace('c1'))], 1, KINDS)).toBeNull();
    expect(traceAfter([ev(2, 'project', 'updated'), ev(3, 'link', 'created', trace('c1'))], 1, KINDS)).toBeNull();
    expect(traceAfter([ev(2, 'link', 'created', trace('c1', 'relates'))], 1, KINDS)).toBeNull();
    expect(traceAfter([ev(1, 'link', 'created', trace('c1'))], 1, KINDS)).toBeNull();
  });

  it('comptée si elle n’a pas été remise ; la baisse tracée d’une autre demande ne la remet pas', () => {
    const move = (delta: number, change: EnvelopeMove['change']): EnvelopeMove => ({ seq: 0, delta, change });
    const already = (...moves: EnvelopeMove[]) => envelopeAlreadyMoved(moves, 'c1', 4000);
    expect(already()).toBe(false);
    expect(already(move(4000, { id: 'c1' }))).toBe(true);
    expect(already(move(4000, 'erased'))).toBe(true);
    expect(already(move(4000, { id: 'c2' }), move(4000, null))).toBe(false);
    expect(already(move(4000, 'erased'), move(-4000, null))).toBe(false);
    expect(already(move(-4000, null), move(4000, 'erased'))).toBe(true);
    expect(already(move(4000, 'erased'), move(-4000, { id: 'c2' }))).toBe(true);
  });
});
