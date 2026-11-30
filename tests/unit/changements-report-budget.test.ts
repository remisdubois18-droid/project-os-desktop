/**
 * BAO-15, étape 4 — règles pures du report d'une demande approuvée au budget (`src/core/changes/report-budget.ts`) : montant reporté (impact sur le
 * coût positif d'une demande approuvée, sinon une raison), types de ligne qui suivent le prévu, champs demandés à la personne, ligne nouvelle
 * (titre « Changement <réf.> : <titre> », prévu = impact, aucun autre montant, aucune date inventée) ; relance 1 (D-274, réponse 14) : l'enveloppe
 * relevée du même montant, et ses cas prudents. Valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import { budgetLineParams, budgetLineTitle, budgetLineTypes, budgetReportAmount, envelopeRaiseOf, missingAsked, type BudgetLineType } from '../../src/core/changes/report-budget';
import type { FinanceConfigState } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { phasesMethod } from '../../src/core/methods/builtin';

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
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, 1000, true)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 10000, after: 11000 });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 0.1, 0.2, true)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 0.1, after: 0.3 });
  });
  it('sans champ d’enveloppe dans la méthode : rien à relever', () => {
    expect(envelopeRaiseOf(null, 10000, 1000, true)).toEqual({ kind: 'no_field' });
  });
  it('champ vide (ou non numérique) : jamais 0 + impact', () => {
    for (const v of [undefined, null, '', 'dix mille', Number.NaN]) expect(envelopeRaiseOf('enveloppe_budgetaire', v as never, 1000, true)).toEqual({ kind: 'empty' });
  });
  it('enveloppe saisie à 0 : relevée (0 est une valeur saisie)', () => {
    expect(envelopeRaiseOf('enveloppe_budgetaire', 0, 1000, true)).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 0, after: 1000 });
  });
  it('compte sans projects.update : rien à relever', () => {
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, 1000, false)).toEqual({ kind: 'no_right' });
  });
  it('impact nul ou négatif : rien, enveloppe comprise', () => {
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, -500, true)).toEqual({ kind: 'nothing' });
    expect(envelopeRaiseOf('enveloppe_budgetaire', 10000, 0, true)).toEqual({ kind: 'nothing' });
  });
});
