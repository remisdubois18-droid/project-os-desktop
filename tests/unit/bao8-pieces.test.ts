/**
 * BAO-8 étape 4, sous-étape 4c-3 (D-274) — pièces d'achat datées dans la lecture du budget (`projectBudget`, `computeBudget`).
 * Exemple R3 de la fiche, nombres écrits à la main :
 *
 *   Ligne 2026-03-01 → 2027-12-31 : prévu 10 000, commandé 6 000 et payé 3 000 saisis
 *   Commande 6 000 € du 2026-03-10 ; facture 2 000 € payée le 2027-01-10 ; facture 1 000 € non payée
 *   → 2026 : commandé 6 000 ; 2027 : payé 2 000 ; année non connue : payé 1 000 ; totaux inchangés
 */
import { describe, expect, it } from 'vitest';
import type { FinanceConfig } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeBudget, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { projectBudget } from '../../src/core/finance/project-budget';
import { simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedProcurement } from '../../src/core/procurement';

function withDate(def: MethodDefinition): MethodDefinition {
  const out = structuredClone(def);
  (out.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
  return out;
}
const financeOnly = withDate(withRecommendedFinance({ ...simpleMethod, key: 'test.pieces', version: '1.0.0' }));
const def = withDate(withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.pieces', version: '1.0.0' })));

let seq = 0;
function item(typeKey: string, fields: FieldValues, state: string | null = 'en_cours'): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `R-${seq}`, title: `Objet ${seq}`, state, fields, phase: null, rev: 1, deletedAt: null } as unknown as Item;
}
const ligne = (fields: FieldValues = {}) => item('ligne_budgetaire', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000, date_commande: '2026-03-01', fin_ligne: '2027-12-31', ...fields }, 'commandee');

function r3(d: MethodDefinition = def) {
  const l = ligne();
  const commande = item('commande', { ligne_budgetaire: l.id, montant: 6000, date_piece: '2026-03-10' });
  const payee = item('facture', { ligne_budgetaire: l.id, montant: 2000, date_piece: '2026-11-05', date_paiement: '2027-01-10' });
  const ouverte = item('facture', { ligne_budgetaire: l.id, montant: 1000, date_piece: '2026-12-01' });
  const items = [l, commande, payee, ouverte];
  return { l, commande, payee, ouverte, items, summary: projectBudget(d, items, {}) };
}
const without = (d: MethodDefinition, items: Item[]) => computeBudget(d, resolveFinanceConfig(d), items, {});
const yearRows = (s: ReturnType<typeof projectBudget>) => s.outlook!.byYear.map((g) => [g.label, g.count, g.totals.planned, g.totals.committed, g.totals.actual]);

describe('BAO-8 4c-3 — branchement des pièces dans `projectBudget`', () => {
  it('méthode sans bloc des achats : réponse égale à l’appel sans `extra`', () => {
    const l = ligne();
    const autre = item('ligne_budgetaire', { montant_prevu: 500 }, 'demande');
    expect(projectBudget(financeOnly, [l, autre], { enveloppe_budgetaire: 20000 })).toEqual(computeBudget(financeOnly, resolveFinanceConfig(financeOnly), [l, autre], { enveloppe_budgetaire: 20000 }));
  });

  it('bloc des achats sans pièce liée à une ligne : réponse égale à l’appel sans `extra`', () => {
    const l = ligne();
    const sansLigne = item('commande', { montant: 4321, date_piece: '2026-05-05' });
    const devis = item('devis', { montant: 50 });
    const items = [l, sansLigne, devis];
    expect(projectBudget(def, items, {})).toEqual(without(def, items));
    expect(projectBudget(def, items, {}).lines[0]!.linked).toBeUndefined();
  });

  it('exemple R3 : commande à l’année de sa date, facture payée à l’année de son paiement, facture non payée dans aucune année', () => {
    const { l, items, summary } = r3();
    const line = summary.lines.find((x) => x.id === l.id)!;
    expect(line.committedByYear).toEqual([{ year: 2026, amount: 6000 }]);
    expect(line.actualByYear).toEqual([{ year: 2027, amount: 2000 }, { year: null, amount: 1000 }]);
    expect(line.datedOverLine).toBe(false);
    expect(line.linked).toMatchObject({ committed: 6000, actual: 3000 });
    // Par année du projet : le prévu, sans répartition, reste « Non réparti » ; le réel suit les pièces datées.
    expect(yearRows(summary)).toEqual([
      ['2026', 0, 0, 6000, 0],
      ['2027', 0, 0, 0, 2000],
      ['Non réparti', 0, 10000, 0, 0],
      // La ligne, sur deux années, reste comptée dans « Année non connue » (règle de 4c-2, inchangée).
      ['Année non connue', 1, 0, 0, 1000],
    ]);
    // Aucun total, aucune alerte, aucune ventilation par catégorie ou par état ne change.
    const base = without(def, items);
    expect(summary.totals).toEqual(base.totals);
    expect(summary.totals).toEqual({ planned: 10000, committed: 6000, actual: 3000 });
    expect(summary.variances).toEqual(base.variances);
    expect(summary.alerts).toEqual(base.alerts);
    expect(summary.byCategory).toEqual(base.byCategory);
    expect(summary.byState).toEqual(base.byState);
    expect(summary.outlook!.totals).toEqual(base.outlook!.totals);
  });

  it('les éléments ne sont pas modifiés ; une pièce annulée ou supprimée ne compte pas', () => {
    const { l, items } = r3();
    const annulee = item('facture', { ligne_budgetaire: l.id, montant: 9999, date_paiement: '2029-01-01' }, 'annulee');
    const supprimee = { ...item('commande', { ligne_budgetaire: l.id, montant: 8888, date_piece: '2030-01-01' }), deletedAt: '2026-01-01T00:00:00Z' } as Item;
    const all = [...items, annulee, supprimee];
    const before = structuredClone(all);
    const line = projectBudget(def, all, {}).lines.find((x) => x.id === l.id)!;
    expect(all).toEqual(before);
    expect(line.committedByYear).toEqual([{ year: 2026, amount: 6000 }]);
    expect(line.actualByYear).toEqual([{ year: 2027, amount: 2000 }, { year: null, amount: 1000 }]);
    expect(line.linked!.sources.map((x) => x.itemId)).not.toContain(annulee.id);
    expect(line.linked!.sources.map((x) => x.itemId)).not.toContain(supprimee.id);
  });
});
