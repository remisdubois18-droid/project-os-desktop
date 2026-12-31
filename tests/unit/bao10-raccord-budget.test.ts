/** BAO-10 étape 1 — contrat du raccord au budget : engagé et réalisé par ligne liée, pièces sans ligne ; forme `extra`. */
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import * as finance from '../../src/core/finance';
import { lineSpan, realByYear } from '../../src/core/finance/budget-years';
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
        paid: 0,
        paidUnknownCount: 0,
        sources: [
          { itemId: bc1.id, ref: bc1.ref, kind: 'order', amount: 400, date: null, paidDate: null },
          { itemId: bc2.id, ref: bc2.ref, kind: 'order', amount: 100.5, date: null, paidDate: null },
          { itemId: fa1.id, ref: fa1.ref, kind: 'invoice', amount: 300, date: null, paidDate: null },
        ],
        explanation: 'Commandé selon les pièces : 2 commandes non annulées liées ; facturé selon les pièces : 300,00 € (1 facture non annulée liée), dont payé : 0,00 € ; d’après « Montant » des pièces. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.',
      },
      {
        lineId: l2.id,
        committed: 0,
        actual: 0,
        paid: 0,
        paidUnknownCount: 0,
        sources: [{ itemId: faVide.id, ref: faVide.ref, kind: 'invoice', amount: 0, date: null, paidDate: null }],
        explanation: 'Commandé selon les pièces : 0 commande non annulée liée ; facturé selon les pièces : 0,00 € (1 facture non annulée liée), dont payé : 0,00 € ; d’après « Montant » des pièces ; 1 pièce sans montant comptée pour 0. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.',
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
        [l1.id]: {
          committed: 500.5,
          actual: 300,
          paid: 0,
          paidUnknownCount: 0,
          explanation: feed.lines[0]!.explanation,
          sources: [
            { itemId: bc1.id, kind: 'order', amount: 400, date: null, paidDate: null },
            { itemId: bc2.id, kind: 'order', amount: 100.5, date: null, paidDate: null },
            { itemId: fa1.id, kind: 'invoice', amount: 300, date: null, paidDate: null },
          ],
        },
        [l2.id]: { committed: 0, actual: 0, paid: 0, paidUnknownCount: 0, explanation: feed.lines[1]!.explanation, sources: [{ itemId: faVide.id, kind: 'invoice', amount: 0, date: null, paidDate: null }] },
      },
      // D-1460 : la commande sans ligne se dit, sans entrer dans les totaux.
      unattachedOpen: feed.unattachedOpen,
    });
    expect(feed.unattachedOpen.length).toBeGreaterThan(0);
  });

  it('non configuré : vide', () => {
    expect(procurementBudgetFeed(simpleMethod, resolveProcurementConfig(simpleMethod), items)).toEqual({ configured: false, lines: [], unattached: [], unattachedPaid: [], unattachedOpen: [] });
  });
});

/* ------------------------------------------------------------------ Étape 4 : pièces datées et « dont payé » (D-270, D-271, D-274) */

describe('étape 4 — dates des pièces et part payée (valeurs à la main)', () => {
  /** Bloc de l'exemple ; `withPayment: false` retire `paymentDateField` de la facture (type sans date de paiement). */
  function methodWith(withPayment: boolean, extraInvoiceType = false): MethodDefinition {
    const d = structuredClone(def);
    const cfg = d.modules!.procurement as { pieces: { typeKey: string; paymentDateField?: string }[] };
    if (!withPayment) delete cfg.pieces.find((p) => p.typeKey === 'facture')!.paymentDateField;
    if (extraInvoiceType) {
      // Second type de facture, sans date de paiement désignée (types mêlés).
      const facture = d.objectTypes.find((t) => t.key === 'facture')!;
      d.objectTypes.push({ ...structuredClone(facture), key: 'facture_ancienne', label: 'Facture ancienne', pluralLabel: 'Factures anciennes', refPrefix: 'FX' });
      const base = cfg.pieces.find((p) => p.typeKey === 'facture')!;
      const { paymentDateField: _omit, ...rest } = base;
      cfg.pieces.push({ ...rest, typeKey: 'facture_ancienne' });
    }
    return d;
  }
  const feedOf = (d: MethodDefinition, list: Item[]) => procurementBudgetFeed(d, resolveProcurementConfig(d), list);

  seq = 100;
  const ligne = item('ligne_budgetaire', { montant_prevu: 9000 }, 'commandee');
  const bc = item('commande', { ligne_budgetaire: ligne.id, montant: 6000, date_piece: '2026-03-10' });
  const faPayee = item('facture', { ligne_budgetaire: ligne.id, montant: 2000, date_piece: '2026-12-20', date_paiement: '2027-01-10' });
  const faNonPayee = item('facture', { ligne_budgetaire: ligne.id, montant: 1000 });
  const base = [ligne, bc, faPayee, faNonPayee];

  it('type qui désigne la date de paiement : paid = factures payées, aucune inconnue', () => {
    const feed = feedOf(methodWith(true), base);
    expect(feed.lines).toHaveLength(1);
    const l = feed.lines[0]!;
    expect(l).toMatchObject({ lineId: ligne.id, committed: 6000, actual: 3000, paid: 2000, paidUnknownCount: 0 });
    expect(l.sources).toEqual([
      { itemId: bc.id, ref: bc.ref, kind: 'order', amount: 6000, date: '2026-03-10', paidDate: null },
      { itemId: faPayee.id, ref: faPayee.ref, kind: 'invoice', amount: 2000, date: '2026-12-20', paidDate: '2027-01-10' },
      { itemId: faNonPayee.id, ref: faNonPayee.ref, kind: 'invoice', amount: 1000, date: null, paidDate: null },
    ]);
    expect(l.explanation).toBe(
      'Commandé selon les pièces : 1 commande non annulée liée ; facturé selon les pièces : 3 000,00 € (2 factures non annulées liées), dont payé : 2 000,00 € ; d’après « Montant » des pièces. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.',
    );
  });

  it('type sans date de paiement : paid 0, toutes inconnues, « dont payé : non connu »', () => {
    const d = methodWith(false);
    const l = feedOf(d, base).lines[0]!;
    expect(l).toMatchObject({ committed: 6000, actual: 3000, paid: 0, paidUnknownCount: 2 });
    // Le champ existe encore sur le type, mais le bloc ne le désigne pas : il n'est pas lu.
    expect(l.sources.map((s) => s.paidDate)).toEqual([null, null, null]);
    expect(l.sources.map((s) => s.date)).toEqual(['2026-03-10', '2026-12-20', null]);
    expect(l.explanation).toBe(
      'Commandé selon les pièces : 1 commande non annulée liée ; facturé selon les pièces : 3 000,00 € (2 factures non annulées liées), dont payé : non connu ; d’après « Montant » des pièces. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.',
    );
  });

  it('types mêlés : « dont payé : N € ; k facture d’un type sans date de paiement »', () => {
    const d = methodWith(true, true);
    const ancienne = item('facture_ancienne', { ligne_budgetaire: ligne.id, montant: 500, date_paiement: '2026-05-05' });
    const l = feedOf(d, [...base, ancienne]).lines[0]!;
    expect(l).toMatchObject({ committed: 6000, actual: 3500, paid: 2000, paidUnknownCount: 1 });
    expect(l.sources.find((s) => s.itemId === ancienne.id)).toEqual({ itemId: ancienne.id, ref: ancienne.ref, kind: 'invoice', amount: 500, date: null, paidDate: null });
    expect(l.explanation).toBe(
      'Commandé selon les pièces : 1 commande non annulée liée ; facturé selon les pièces : 3 500,00 € (3 factures non annulées liées), dont payé : 2 000,00 € ; 1 facture d’un type sans date de paiement ; d’après « Montant » des pièces. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.',
    );
    const deux = item('facture_ancienne', { ligne_budgetaire: ligne.id, montant: 100 });
    expect(feedOf(d, [...base, ancienne, deux]).lines[0]!.explanation).toContain('dont payé : 2 000,00 € ; 2 factures d’un type sans date de paiement ;');
  });

  it('ligne sans facture : « dont payé : 0 € » (aucune facture inconnue), avec ou sans date de paiement désignée', () => {
    for (const withPayment of [true, false]) {
      const l = feedOf(methodWith(withPayment), [ligne, bc]).lines[0]!;
      expect(l).toMatchObject({ actual: 0, paid: 0, paidUnknownCount: 0 });
      expect(l.explanation).toContain('facturé selon les pièces : 0,00 € (0 facture non annulée liée), dont payé : 0,00 € ;');
    }
  });

  it('facture annulée payée : absente des sources, du facturé et du payé', () => {
    const annulee = item('facture', { ligne_budgetaire: ligne.id, montant: 700, date_paiement: '2026-06-01' }, 'annulee');
    const l = feedOf(methodWith(true), [...base, annulee]).lines[0]!;
    expect(l).toMatchObject({ actual: 3000, paid: 2000, paidUnknownCount: 0 });
    expect(l.sources.map((s) => s.itemId)).not.toContain(annulee.id);
  });

  it('date illisible : null (pièce et paiement) ; facture non payée', () => {
    const bizarre = item('facture', { ligne_budgetaire: ligne.id, montant: 50, date_piece: '10/03/2026', date_paiement: '2026-02-30x' });
    const l = feedOf(methodWith(true), [...base, bizarre]).lines[0]!;
    expect(l.sources.find((s) => s.itemId === bizarre.id)).toMatchObject({ date: null, paidDate: null });
    expect(l).toMatchObject({ actual: 3050, paid: 2000, paidUnknownCount: 0 });
  });

  it('avoir de −200 € payé : gardé avec son signe dans le facturé et le payé', () => {
    const avoir = item('facture', { ligne_budgetaire: ligne.id, montant: -200, date_paiement: '2027-02-01' });
    const l = feedOf(methodWith(true), [...base, avoir]).lines[0]!;
    expect(l).toMatchObject({ actual: 2800, paid: 1800, paidUnknownCount: 0 });
    expect(l.sources.find((s) => s.itemId === avoir.id)).toMatchObject({ amount: -200, paidDate: '2027-02-01' });
    expect(l.explanation).toContain('facturé selon les pièces : 2 800,00 € (3 factures non annulées liées), dont payé : 1 800,00 €');
  });

  it('toBudgetExtra : par ligne committed, actual, paid, paidUnknownCount, explication ; par source itemId, kind, amount, date, paidDate', () => {
    const spy = vi.spyOn(finance, 'computeBudget');
    const feed = feedOf(methodWith(true), base);
    expect(toBudgetExtra(feed)).toEqual({
      lines: {
        [ligne.id]: {
          committed: 6000,
          actual: 3000,
          paid: 2000,
          paidUnknownCount: 0,
          explanation: 'Commandé selon les pièces : 1 commande non annulée liée ; facturé selon les pièces : 3 000,00 € (2 factures non annulées liées), dont payé : 2 000,00 € ; d’après « Montant » des pièces. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.',
          sources: [
            { itemId: bc.id, kind: 'order', amount: 6000, date: '2026-03-10', paidDate: null },
            { itemId: faPayee.id, kind: 'invoice', amount: 2000, date: '2026-12-20', paidDate: '2027-01-10' },
            { itemId: faNonPayee.id, kind: 'invoice', amount: 1000, date: null, paidDate: null },
          ],
        },
      },
    });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('chaîne sans computeBudget : les sources de toBudgetExtra donnent le commandé et le payé par année (ligne 2026-2027)', () => {
    const sources = toBudgetExtra(feedOf(methodWith(true), base)).lines![ligne.id]!.sources;
    const real = realByYear({ span: lineSpan('2026-01-01', '2027-12-31'), committed: 6000, actual: 3000, tracked: { committed: true, actual: true }, sources });
    expect(real.committedByYear).toEqual([{ year: 2026, amount: 6000 }]);
    expect(real.actualByYear).toEqual([
      { year: 2027, amount: 2000 },
      { year: null, amount: 1000 },
    ]);
    expect(real.datedOverLine).toBe(false);
  });
});
