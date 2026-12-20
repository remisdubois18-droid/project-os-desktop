/**
 * Audit du 18/12/2026, constat TRV-11 (chantier U5) : phrase « Prévu X €, déjà commandé Y € : il reste Z € » de l'onglet Budget,
 * calculée sur le vrai résumé (`computeBudget`). Valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeBudget, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { budgetHeadline } from '../../src/core/finance/budget-headline';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.u5.budget', version: '1.0.0' });

function line(ref: string, fields: FieldValues, state = 'demande'): Item {
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey: 'ligne_budgetaire',
    ref,
    title: `Ligne ${ref}`,
    state,
    fields,
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as unknown as Item;
}

const summary = (items: Item[], project: FieldValues = {}) => computeBudget(def, resolveFinanceConfig(def), items, project);
const nb = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('phrase du reste (TRV-11)', () => {
  const items = [line('B-1', { montant_prevu: 30000, montant_engage: 12000 }), line('B-2', { montant_prevu: 5000 })];

  it('sans budget du projet : le reste se compte sur le prévu (prévu − commandé)', () => {
    const h = budgetHeadline(summary(items))!;
    expect(nb(h.text)).toBe('Prévu 35 000 €, déjà commandé 12 000 € : il reste 23 000 € sur le prévu.');
    expect(h.overrun).toBe(false);
    expect(nb(h.how)).toContain('total prévu − total commandé = 35 000 € − 12 000 € = 23 000 €');
    expect(h.how).toContain('Renseignez le budget du projet');
  });

  it('avec le budget du projet : le reste se compte sur lui (budget − commandé)', () => {
    const h = budgetHeadline(summary(items, { enveloppe_budgetaire: 50000 }))!;
    expect(nb(h.text)).toBe('Budget du projet 50 000 €, prévu 35 000 €, déjà commandé 12 000 € : il reste 38 000 € sur le budget du projet.');
    expect(h.how).toContain('champ « Enveloppe budgétaire » de la fiche du projet');
  });

  it('dépassement : le commandé au-delà du budget du projet est dit, sans reste négatif', () => {
    const h = budgetHeadline(summary([line('B-1', { montant_prevu: 30000, montant_engage: 61000 })], { enveloppe_budgetaire: 60000 }))!;
    expect(nb(h.text)).toBe('Budget du projet 60 000 €, prévu 30 000 €, déjà commandé 61 000 € : le commandé dépasse le budget du projet de 1 000 €.');
    expect(h.overrun).toBe(true);
  });

  it('budget du projet seul, sans ligne : tout reste', () => {
    expect(nb(budgetHeadline(summary([], { enveloppe_budgetaire: 50000 }))!.text)).toBe('Budget du projet 50 000 €, prévu 0 €, déjà commandé 0 € : il reste 50 000 € sur le budget du projet.');
  });

  it('ni budget du projet ni ligne : rien à dire', () => {
    expect(budgetHeadline(summary([]))).toBeNull();
  });

  it('ligne annulée non comptée, comme les totaux', () => {
    const h = budgetHeadline(summary([...items, line('B-3', { montant_prevu: 9000, montant_engage: 9000 }, 'annulee')]))!;
    expect(nb(h.text)).toContain('il reste 23 000 €');
  });
});
