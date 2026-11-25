/** BAO-10 étape 1 — contrat du raccord au budget : engagé et réalisé par ligne liée, pièces sans ligne ; forme `extra`. */
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import * as finance from '../../src/core/finance';
import { simpleMethod } from '../../src/core/methods/builtin';
import { procurementBudgetFeed, resolveProcurementConfig, toBudgetExtra, withRecommendedProcurement } from '../../src/core/procurement';

const def: MethodDefinition = withRecommendedProcurement(finance.withRecommendedFinance({ ...simpleMethod, key: 'test.bao10', version: '1.0.0' }));
const state = resolveProcurementConfig(def);

let seq = 0;
function item(typeKey: string, fields: FieldValues, st: string | null = 'en_cours', extra: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `R-${seq}`, title: `Objet ${seq}`, state: st, fields, phase: null, rev: 1, deletedAt: null, ...extra } as unknown as Item;
}

describe('procurementBudgetFeed', () => {
  seq = 0;
  const l1 = item('ligne_budgetaire', { montant_prevu: 1000, montant_engage: 900, montant_realise: 100 }, 'commandee');
  const l2 = item('ligne_budgetaire', {}, 'demande');
  const lGone = item('ligne_budgetaire', {}, 'demande', { deletedAt: '2026-01-01T00:00:00Z' });
  const action = item('action', {}, 'a_faire');
  const bc1 = item('commande', { ligne_budgetaire: l1.id, montant: 400 });
  const bc2 = item('commande', { ligne_budgetaire: l1.id, montant: 100.5 });
  const bcAnnulee = item('commande', { ligne_budgetaire: l1.id, montant: 9999 }, 'annulee');
  const fa1 = item('facture', { ligne_budgetaire: l1.id, montant: 300 });
  const faVide = item('facture', { ligne_budgetaire: l2.id });
  const dv = item('devis', { montant: 50 });
  const sansLigne = item('commande', { montant: 7 });
  const ligneSupprimee = item('facture', { ligne_budgetaire: lGone.id, montant: 8 });
  const ligneEtrangere = item('facture', { ligne_budgetaire: action.id, montant: 9 });
  const supprimee = item('facture', { ligne_budgetaire: l1.id, montant: 1 }, 'en_cours', { deletedAt: '2026-01-01T00:00:00Z' });
  const items = [l1, l2, lGone, action, bc1, bc2, bcAnnulee, fa1, faVide, dv, sansLigne, ligneSupprimee, ligneEtrangere, supprimee];

  // D-271, réponses 9 et 10 : « commandé » et « facturé … dont payé : non connu » (alignement de la coordination, P-6 à BAO-10).
  it('engagé (commandes) et réalisé (factures) par ligne liée, avec leurs sources', () => {
    const spy = vi.spyOn(finance, 'computeBudget');
    const feed = procurementBudgetFeed(def, state, items);
    expect(spy).not.toHaveBeenCalled();
    expect(feed.configured).toBe(true);
    expect(feed.lines).toEqual([
      {
        lineId: l1.id,
        committed: 500.5,
        actual: 300,
        sources: [
          { itemId: bc1.id, ref: bc1.ref, kind: 'order', amount: 400 },
          { itemId: bc2.id, ref: bc2.ref, kind: 'order', amount: 100.5 },
          { itemId: fa1.id, ref: fa1.ref, kind: 'invoice', amount: 300 },
        ],
        explanation: 'Commandé selon les pièces : 2 commandes non annulées liées ; facturé selon les pièces : 300 € (1 facture non annulée liée), dont payé : non connu ; champ lu : « Montant ». Montants saisis de la ligne inchangés.',
      },
      {
        lineId: l2.id,
        committed: 0,
        actual: 0,
        sources: [{ itemId: faVide.id, ref: faVide.ref, kind: 'invoice', amount: 0 }],
        explanation: 'Commandé selon les pièces : 0 commande non annulée liée ; facturé selon les pièces : 0 € (1 facture non annulée liée), dont payé : non connu ; champ lu : « Montant » ; 1 pièce sans montant comptée pour 0. Montants saisis de la ligne inchangés.',
      },
    ]);
    expect(feed.unattached.map((s) => s.itemId)).toEqual([sansLigne.id, ligneSupprimee.id, ligneEtrangere.id]);
    for (const l of feed.lines) for (const i of items) expect(l.explanation).not.toContain(i.title);
    spy.mockRestore();
  });

  it('les valeurs saisies des lignes ne sont pas touchées', () => {
    const before = structuredClone(items);
    procurementBudgetFeed(def, state, items);
    expect(items).toEqual(before);
  });

  it('se convertit sans perte vers le paramètre `extra` de computeBudget (Demande 1)', () => {
    const feed = procurementBudgetFeed(def, state, items);
    expect(toBudgetExtra(feed)).toEqual({
      lines: {
        [l1.id]: { committed: 500.5, actual: 300, sources: [{ itemId: bc1.id }, { itemId: bc2.id }, { itemId: fa1.id }] },
        [l2.id]: { committed: 0, actual: 0, sources: [{ itemId: faVide.id }] },
      },
    });
  });

  it('non configuré : vide', () => {
    expect(procurementBudgetFeed(simpleMethod, resolveProcurementConfig(simpleMethod), items)).toEqual({ configured: false, lines: [], unattached: [] });
  });
});
