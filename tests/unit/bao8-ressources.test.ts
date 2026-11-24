/**
 * BAO-8, étape 3 (UC-18 ; D-268) — coût des ressources au budget : **totaux seulement**, jamais une personne, un taux ni un
 * coût par élément. Domaine pur ; le coût vient de l'aide figée de BAO-5 (`computeResourceCost`, R-a3 : `total` compte les
 * éléments terminés, `remaining` non), jamais recalculé ici. Nombres attendus écrits à la main.
 *
 *   A : à faire, 8 j, Marie (450 €/j)   → 3 600 €
 *   B : terminée, 4 j, Paul (300 €/j)   → 1 200 €
 *   C : annulée, 5 j, Marie             → exclue
 *   coût prévu = 4 800 € (12 j) ; coût restant = 3 600 € (8 j) ; total prévu des lignes 2 000 € → budget complet 6 800 €
 *
 * (Nombres choisis pour qu'aucun total ne contienne l'écriture d'un taux : l'essai cherche « 450 », « 300 » et « 1200 ».)
 */
import { describe, expect, it } from 'vitest';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { budgetExportDocument, computeBudget, resolveFinanceConfig, resourceCostForBudget, resourcesOutlook, resourcesReadable, withRecommendedFinance, withResourcesOutlook } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import type { PeopleDirectory } from '../../src/core/people';
import type { StoredRate } from '../../src/core/resources';
import { computeResourceCost } from '../../src/core/resources/cost';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8r', version: '1.0.0' });
const state = resolveFinanceConfig(def);

let seq = 0;
function item(typeKey: string, fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey,
    ref: `X-${seq}`,
    title: `Élément ${seq}`,
    state: typeKey === 'action' ? 'a_faire' : 'demande',
    fields,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
    ...over,
  } as unknown as Item;
}
const people: PeopleDirectory = {
  people: [
    { id: 'marie', name: 'Marie Durand-PERS', accountId: null, aliases: [] },
    { id: 'paul', name: 'Paul Petit-PERS', accountId: null, aliases: [] },
  ],
};
const RATES: StoredRate[] = [
  { personId: 'marie', amount: 450, currency: '€', unit: 'j' },
  { personId: 'paul', amount: 300, currency: '€', unit: 'j' },
];
const actions = () => [
  item('action', { responsable: 'Marie Durand-PERS', charge: 8 }),
  item('action', { responsable: 'Paul Petit-PERS', charge: 4 }, { state: 'terminee' }),
  item('action', { responsable: 'Marie Durand-PERS', charge: 5 }, { state: 'annulee' }),
];
const costOf = (items: Item[], rates: StoredRate[]) => computeResourceCost(def, state, items, { people, parts: new Map(), rates });
const budgetLine = item('ligne_budgetaire', { montant_prevu: 2000, montant_engage: 600 });
const summary = (): BudgetSummary => computeBudget(def, state, [budgetLine], {});

describe('BAO-8 étape 3 — coût des ressources : totaux à la main', () => {
  it('coût prévu = `total` (terminés compris) 4 800 € ; coût restant = `remaining` 3 600 € ; budget complet = 2 000 + 4 800', () => {
    const r = resourcesOutlook({ cost: costOf(actions(), RATES), currency: '€', planned: 2000 });
    expect(r.status).toBe('shown');
    expect(r.unit).toBe('j');
    expect(r.total).toEqual({ cost: 4800, load: 12, unratedLoad: 0 });
    expect(r.remaining).toEqual({ cost: 3600, load: 8, unratedLoad: 0 });
    expect(r.complete).toBe(6800);
    expect(r.message).toMatch(/4\s800\s€.*3\s600\s€/);
    const text = (key: string) => r.explanations.find((e) => e.key === key)!;
    expect(text('resources_cost').value).toBe(4800);
    expect(text('resources_cost').text).toMatch(/éléments terminés compris/);
    expect(text('resources_remaining').value).toBe(3600);
    expect(text('resources_remaining').label).toBe('Coût restant des ressources');
    expect(text('budget_complete').value).toBe(6800);
    expect(text('budget_complete').text).toMatch(/2\s000\s€ \+ 4\s800\s€ = 6\s800\s€/);
    // Q4 : jamais « reste à faire » pour ce montant.
    expect(JSON.stringify(r)).not.toMatch(/reste à faire/i);
  });

  it('aucune personne, aucun taux, aucun coût par élément : seulement des totaux', () => {
    const cost = costOf(actions(), RATES);
    const r = resourcesOutlook({ cost, currency: '€', planned: 2000 });
    const json = JSON.stringify(r);
    for (const secret of ['PERS', 'marie', 'paul', '450', '300', '1200', '1 200', 'id-', 'X-']) expect(json, secret).not.toContain(secret);
    expect(Object.keys(r).sort()).toEqual(['complete', 'explanations', 'message', 'remaining', 'status', 'total', 'unit', 'valuedActual']);
    expect(Object.keys(r.total!).sort()).toEqual(['cost', 'load', 'unratedLoad']);
    // Le résumé enrichi ne porte rien d'autre du coût reçu (ni `people`, ni `items`, ni `notApplied`).
    const s = withResourcesOutlook(summary(), cost);
    const all = JSON.stringify(s.outlook!.resources);
    for (const secret of ['PERS', 'marie', 'paul', '"rate"', 'people', 'items', 'notApplied']) expect(all, secret).not.toContain(secret);
  });

  it('une partie de la charge sans taux : coût sur la seule charge qui a un taux, charge sans taux dite', () => {
    const r = resourcesOutlook({ cost: costOf(actions(), [RATES[0]!]), currency: '€', planned: 2000 });
    expect(r.status).toBe('shown');
    expect(r.total).toEqual({ cost: 3600, load: 12, unratedLoad: 4 });
    expect(r.complete).toBe(5600);
    expect(r.explanations.find((e) => e.key === 'resources_cost')!.text).toMatch(/4 j sans taux appliqué/);
  });

  it('sans taux : « coût des ressources non calculé (aucun taux) », jamais 0', () => {
    const r = resourcesOutlook({ cost: costOf(actions(), []), currency: '€', planned: 2000 });
    expect(r.status).toBe('no_rate');
    expect(r.message).toMatch(/^Coût des ressources non calculé \(aucun taux\)/);
    expect(r.total).toBeNull();
    expect(r.remaining).toBeNull();
    expect(r.complete).toBeNull();
    for (const e of r.explanations) expect(e.value, e.key).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/\d\s€/);
  });

  it('aucune charge saisie : non calculé, jamais 0 ; charge non configurée : dit', () => {
    const none = resourcesOutlook({ cost: costOf([], RATES), currency: '€', planned: 2000 });
    expect([none.status, none.total, none.complete]).toEqual(['no_load', null, null]);
    expect(none.message).toMatch(/aucune charge saisie/);
    const off = resourcesOutlook({ cost: { configured: false, unit: '', total: { cost: 0, load: 0, unratedLoad: 0 }, remaining: { cost: 0, load: 0, unratedLoad: 0 } }, currency: '€', planned: 2000 });
    expect([off.status, off.total]).toEqual(['not_configured', null]);
    expect(off.message).toMatch(/ne configure pas la charge/);
  });

  it('sans le droit (`cost: null`) : « coût des ressources non montré (droit) », aucun montant, même phrase quelle que soit la cause', () => {
    const r = resourcesOutlook({ cost: null, currency: '€', planned: 2000 });
    expect(r.status).toBe('hidden');
    expect(r.message).toMatch(/^Coût des ressources non montré \(droit\)/);
    expect([r.total, r.remaining, r.complete, r.unit]).toEqual([null, null, null, null]);
    expect(JSON.stringify(r)).not.toMatch(/\d\s€/);
  });

  it('aucun type ne suit le prévu : coût montré, budget complet non calculé', () => {
    const r = resourcesOutlook({ cost: costOf(actions(), RATES), currency: '€', planned: null });
    expect(r.total!.cost).toBe(4800);
    expect(r.complete).toBeNull();
    expect(r.explanations.find((e) => e.key === 'budget_complete')!.text).toMatch(/non calculé/);
  });

  it('réalisé valorisé : non relié dans cette version, aucun montant (demande BAO-8-D8)', () => {
    for (const cost of [costOf(actions(), RATES), null]) {
      const r = resourcesOutlook({ cost, currency: '€', planned: 2000 });
      expect(r.valuedActual).toEqual({ value: null, message: 'Réalisé valorisé non relié dans cette version.' });
    }
  });
});

describe('BAO-8 étape 3, relance 1 — ce que le budget prend de `resources.project` (m1), lecture en panne (m2), phrases (m3)', () => {
  const zero = { cost: 0, load: 0, unratedLoad: 0 };
  it('m1 — sans le droit des taux : toujours `null` (donc « non montré (droit) »), que la charge soit configurée ou non', () => {
    expect(resourceCostForBudget({ rateAccess: false, configured: false, cost: null })).toBeNull();
    expect(resourceCostForBudget({ rateAccess: false, configured: true, cost: null })).toBeNull();
    // Même un coût présent par erreur n'est pas pris sans le droit.
    expect(resourceCostForBudget({ rateAccess: false, configured: true, cost: costOf(actions(), RATES) })).toBeNull();
    for (const configured of [true, false]) expect(resourcesOutlook({ cost: resourceCostForBudget({ rateAccess: false, configured, cost: null }), currency: '€', planned: 2000 }).status).toBe('hidden');
  });

  it('m1 — avec le droit des taux et une méthode qui ne configure pas la charge : état `not_configured`, aucun montant', () => {
    const cost = resourceCostForBudget({ rateAccess: true, configured: false, cost: null });
    expect(cost).toEqual({ configured: false, unit: '', total: zero, remaining: zero });
    const r = resourcesOutlook({ cost, currency: '€', planned: 2000 });
    expect(r.status).toBe('not_configured');
    expect(r.message).toBe('Coût des ressources non calculé : la méthode de ce projet ne configure pas la charge.');
    expect([r.total, r.remaining, r.complete, r.unit]).toEqual([null, null, null, null]);
    expect(JSON.stringify(r)).not.toMatch(/\d\s€/);
  });

  it('m1 — avec le droit et la charge configurée : les deux totaux et l’unité, rien d’autre du coût reçu', () => {
    const cost = resourceCostForBudget({ rateAccess: true, configured: true, cost: costOf(actions(), RATES) })!;
    expect(Object.keys(cost).sort()).toEqual(['configured', 'remaining', 'total', 'unit']);
    expect(cost.total).toEqual({ cost: 4800, load: 12, unratedLoad: 0 });
    expect(JSON.stringify(cost)).not.toMatch(/PERS|marie|paul|450|300/);
    // Droit accordé mais coût absent (ne devrait pas arriver) : choix prudent, « non montré ».
    expect(resourceCostForBudget({ rateAccess: true, configured: true, cost: null })).toBeNull();
  });

  it('m2 — lecture en panne : état `unavailable`, phrase distincte de « (droit) », aucun montant, quel que soit le coût passé', () => {
    for (const cost of [null, costOf(actions(), RATES)]) {
      const r = resourcesOutlook({ cost, unavailable: true, currency: '€', planned: 2000 });
      expect(r.status).toBe('unavailable');
      expect(r.message).toBe('Coût des ressources non lu : sa lecture a échoué.');
      expect(r.message).not.toMatch(/droit/);
      expect([r.total, r.remaining, r.complete, r.unit]).toEqual([null, null, null, null]);
      for (const e of r.explanations) expect(e.value, e.key).toBeNull();
      expect(JSON.stringify(r)).not.toMatch(/\d\s€|PERS|450|300/);
    }
    const s = withResourcesOutlook(summary(), null, { unavailable: true });
    expect(s.outlook!.resources!.status).toBe('unavailable');
    expect(withResourcesOutlook(summary(), null).outlook!.resources!.status).toBe('hidden');
  });

  it('m3 — phrases exactes : le coût porte sur les éléments que le compte lit ; le total prévu des lignes, sur toutes les lignes du projet', () => {
    const r = resourcesOutlook({ cost: costOf(actions(), RATES), currency: '€', planned: 2000 });
    const text = (key: string) => r.explanations.find((e) => e.key === key)!.text.replace(/\s/g, ' ');
    expect(text('resources_cost')).not.toMatch(/total du projet seulement/);
    expect(text('resources_cost')).toBe(
      'Charge des éléments × part × taux de chaque personne, éléments terminés compris, annulés exclus : 4 800 € pour 12 j de charge. Ce coût ne compte que les éléments que votre compte lit. Un seul total est montré, sans personne ni taux. Montré parce que votre compte lit les taux des personnes.',
    );
    expect(text('budget_complete')).toMatch(/^Total prévu des lignes \+ coût prévu des ressources : 2 000 € \+ 4 800 € = 6 800 €\. Le total prévu ne compte que les lignes du budget que votre compte lit ; le coût des ressources ne compte que les éléments que votre compte lit\. Montré à part : /);
  });
});

describe('BAO-8 étape 3 — le budget existant ne change pas', () => {
  it('totaux, écarts, alertes, lignes, ventilations, explications et prévision identiques ; seul `outlook.resources` est ajouté', () => {
    const before = summary();
    const after = withResourcesOutlook(summary(), costOf(actions(), RATES));
    const { resources, ...outlook } = after.outlook!;
    expect({ ...after, outlook }).toEqual(before);
    expect(before.outlook!.resources).toBeUndefined();
    expect(resources!.complete).toBe(6800);
    // Le coût final estimé (étape 4 : le commandé, 600 €) ne reçoit pas le coût des ressources.
    expect(after.outlook!.totals.forecast).toBe(600);
    expect(after.outlook!.alerts).toEqual(before.outlook!.alerts);
  });

  it('budget non configuré : résumé rendu tel quel', () => {
    const s = computeBudget(simpleMethod, resolveFinanceConfig(simpleMethod), [], {});
    expect(s.configured).toBe(false);
    expect(withResourcesOutlook(s, null)).toBe(s);
  });
});

describe('BAO-8 étape 3 — droit lu dans l’aperçu des permissions', () => {
  const mine = (decision: string | null, account: object | null = { id: 'a' }) => ({ account, capabilities: decision === null ? [] : [{ method: 'resources.project', decision }, { method: 'finance.budget', decision: 'granted' }] });
  it('espace individuel (aucun compte) : lecture ; équipe : seulement « always » ou « granted »', () => {
    expect(resourcesReadable(mine(null, null))).toBe(true);
    expect(resourcesReadable(mine('always'))).toBe(true);
    expect(resourcesReadable(mine('granted'))).toBe(true);
    expect(resourcesReadable(mine('partial'))).toBe(false);
    expect(resourcesReadable(mine('denied'))).toBe(false);
    expect(resourcesReadable(mine(null))).toBe(false);
  });
});

describe('BAO-8 étape 3 — export : bloc « Coût des ressources »', () => {
  const doc = (s: BudgetSummary) => budgetExportDocument({ summary: s, projectName: 'P', projectCode: null, today: '2026-11-23', footer: 'f' });
  it('montré : coût prévu, coût restant et budget complet en montants typés ; réalisé valorisé sans montant', () => {
    const { doc: d, typed } = doc(withResourcesOutlook(summary(), costOf(actions(), RATES)));
    const at = d.tables.findIndex((t) => t.heading === 'Coût des ressources');
    expect(at).toBe(d.tables.findIndex((t) => t.heading === 'Prévision') + 1);
    const rows = d.tables[at]!.rows;
    // Espaces du format des montants (insécables) ramenées à l'espace simple pour la comparaison.
    expect(rows.map((r) => [r[0], r[1]!.replace(/\s/g, ' ')])).toEqual([
      ['Coût prévu des ressources', '4 800 €'],
      ['Coût restant des ressources', '3 600 €'],
      ['Budget complet (lignes + ressources)', '6 800 €'],
      ['Réalisé valorisé', '—'],
    ]);
    expect(typed.tables[at]!.map((r) => r?.[1])).toEqual([{ kind: 'amount', value: 4800 }, { kind: 'amount', value: 3600 }, { kind: 'amount', value: 6800 }, null]);
    expect(JSON.stringify(d)).not.toContain('PERS');
  });
  it('non montré (droit) et sans taux : la phrase, « — », aucun montant des ressources', () => {
    for (const [cost, phrase] of [[null, 'non montré (droit)'], [costOf(actions(), []), 'non calculé (aucun taux)']] as const) {
      const { doc: d, typed } = doc(withResourcesOutlook(summary(), cost));
      const at = d.tables.findIndex((t) => t.heading === 'Coût des ressources');
      expect(d.tables[at]!.rows[0]![0]).toBe('Coût des ressources');
      expect(d.tables[at]!.rows[0]![1]).toBe('—');
      expect(d.tables[at]!.rows[0]![2]).toContain(phrase);
      expect(typed.tables[at]!.flat().every((c) => c === null)).toBe(true);
    }
  });
  it('résumé sans `outlook.resources` (calcul pur) : aucun bloc', () => {
    expect(doc(summary()).doc.tables.some((t) => t.heading === 'Coût des ressources')).toBe(false);
  });
});
