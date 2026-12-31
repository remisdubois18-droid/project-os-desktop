/**
 * BAO-8 étape 4, sous-étape 4c-3 (D-274) — pièces d'achat datées dans la lecture du budget (`projectBudget`, `computeBudget`).
 * Exemple R3 de la fiche, nombres écrits à la main :
 *
 *   Ligne 2026-03-01 → 2027-12-31 : prévu 10 000, commandé 6 000 et payé 3 000 saisis
 *   Commande 6 000 € du 2026-03-10 ; facture 2 000 € payée le 2027-01-10 ; facture 1 000 € non payée
 *   → 2026 : commandé 6 000 ; 2027 : payé 2 000.
 * Audit US-036 (DATA-07, D-335) : une seule source par montant — les pièces liées comptent à la place de la saisie (commandé
 * 6 000 d'après la commande, payé 2 000 d'après la facture payée) ; la saisie reste montrée, « non comptée ».
 */
import { describe, expect, it } from 'vitest';
import type { FinanceConfig } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeBudget, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { alignWithPiecesFields } from '../../src/core/finance/budget';
import { projectBudget } from '../../src/core/finance/project-budget';
// Base figée sans budget : la 1.12.0 en porte un, que l'exemple recommandé ne remplace pas (D-393).
import { simpleMethod_1_11_0 as simpleMethod } from '../../src/core/methods/builtin';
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
    // D-1460 : la commande sans ligne se dit en remarque ; rien d'autre ne change.
    const { remarks, ...budget } = projectBudget(def, items, {});
    expect(budget).toEqual(without(def, items));
    expect(remarks!.map((r) => r.itemIds)).toEqual([[sansLigne.id]]);
    expect(projectBudget(def, items, {}).lines[0]!.linked).toBeUndefined();
  });

  it('exemple R3 : commande à l’année de sa date, facture payée à l’année de son paiement, facture non payée dans aucune année', () => {
    const { l, items, summary } = r3();
    const line = summary.lines.find((x) => x.id === l.id)!;
    expect(line.committedByYear).toEqual([{ year: 2026, amount: 6000 }]);
    // D-335 : le payé compté est celui des factures payées (2 000), plus la saisie (3 000) : aucun reste « année non connue ».
    expect(line.actualByYear).toEqual([{ year: 2027, amount: 2000 }]);
    expect(line.datedOverLine).toBe(false);
    expect(line.linked).toMatchObject({ committed: 6000, actual: 3000, counted: { committed: true, paid: true }, entered: { committed: 6000, actual: 3000 } });
    expect(line).toMatchObject({ committed: 6000, actual: 2000 });
    // Par année du projet : le prévu, sans répartition, reste « Non réparti » ; le réel suit les pièces datées.
    expect(yearRows(summary)).toEqual([
      ['2026', 0, 0, 6000, 0],
      ['2027', 0, 0, 0, 2000],
      ['Non réparti', 0, 10000, 0, 0],
      // La ligne, sur deux années, reste comptée dans « Année non connue » (règle de 4c-2, inchangée), sans montant.
      ['Année non connue', 1, 0, 0, 0],
    ]);
    // Totaux d'après les pièces ; sans pièce (calcul sans `extra`), la saisie compte.
    expect(summary.totals).toEqual({ planned: 10000, committed: 6000, actual: 2000 });
    expect(without(def, items).totals).toEqual({ planned: 10000, committed: 6000, actual: 3000 });
    // D-335 (réponse du propriétaire du 2026-12-15) : l'écart entre le réel des pièces et la saisie est une alerte, à corriger ou valider.
    expect(summary.alerts.map((a) => [a.kind, a.level, a.itemId])).toEqual([['pieces_gap', 'warning', items[0]!.id]]);
    expect(summary.alerts[0]!.message.replace(/[\u00a0\u202f]/g, ' ')).toContain('payé d’après les pièces 2 000,00 €, saisi 3 000,00 € (écart 1 000,00 €). Les pièces sont comptées : corrigez la saisie ou reprenez le montant des pièces.');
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
    expect(line.actualByYear).toEqual([{ year: 2027, amount: 2000 }]);
    expect(line.linked!.sources.map((x) => x.itemId)).not.toContain(annulee.id);
    expect(line.linked!.sources.map((x) => x.itemId)).not.toContain(supprimee.id);
  });
});

describe('BAO-8 4c-3 — `linked` d’une ligne : sources entières, part payée, explication, écart', () => {
  it('exemple R3 : payé selon les pièces 2 000 ; écart `{ committed: null, paid: 1000 }` ; sources datées ; explication du module des achats telle quelle', () => {
    const { l, commande, payee, ouverte, summary } = r3();
    const linked = summary.lines.find((x) => x.id === l.id)!.linked!;
    // Espaces des milliers ramenées à l'espace ordinaire pour l'écriture à la main de la phrase.
    expect({ ...linked, explanation: linked.explanation!.replace(/[\u00a0\u202f]/g, ' ') }).toEqual({
      committed: 6000,
      actual: 3000,
      paid: 2000,
      paidUnknownCount: 0,
      explanation:
        'Commandé selon les pièces : 1 commande non annulée liée ; facturé selon les pièces : 3 000,00 € (2 factures non annulées liées), dont payé : 2 000,00 € ; d’après « Montant » des pièces. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.',
      gap: { committed: null, paid: 1000 },
      counted: { committed: true, paid: true },
      entered: { committed: 6000, actual: 3000 },
      sources: [
        { itemId: commande.id, kind: 'order', amount: 6000, date: '2026-03-10', paidDate: null },
        { itemId: payee.id, kind: 'invoice', amount: 2000, date: '2026-11-05', paidDate: '2027-01-10' },
        { itemId: ouverte.id, kind: 'invoice', amount: 1000, date: '2026-12-01', paidDate: null },
      ],
    });
  });

  it('écart du commandé : commandé saisi 6 000, commandes liées 5 000 → 1 000 ; pièces supérieures au saisi → écart négatif', () => {
    const l = ligne();
    const c1 = item('commande', { ligne_budgetaire: l.id, montant: 5000, date_piece: '2026-03-10' });
    const f1 = item('facture', { ligne_budgetaire: l.id, montant: 3500, date_paiement: '2026-06-01' });
    const linked = projectBudget(def, [l, c1, f1], {}).lines[0]!.linked!;
    expect(linked.gap).toEqual({ committed: 1000, paid: -500 });
  });

  it('montant saisi vide : compté 0 ; égalité : `null` des deux côtés', () => {
    const vide = ligne({ montant_engage: null, montant_realise: null });
    const c1 = item('commande', { ligne_budgetaire: vide.id, montant: 400, date_piece: '2026-03-10' });
    expect(projectBudget(def, [vide, c1], {}).lines[0]!.linked!.gap).toEqual({ committed: -400, paid: null });
    const egale = ligne({ montant_engage: 400.1, montant_realise: 0.3 });
    const c2 = item('commande', { ligne_budgetaire: egale.id, montant: 400.1 });
    const f2 = item('facture', { ligne_budgetaire: egale.id, montant: 0.1, date_paiement: '2026-06-01' });
    const f3 = item('facture', { ligne_budgetaire: egale.id, montant: 0.2, date_paiement: '2026-06-02' });
    expect(projectBudget(def, [egale, c2, f2, f3], {}).lines[0]!.linked!.gap).toEqual({ committed: null, paid: null });
  });

  it('facture d’un type sans date de paiement : payé non connu, `gap.paid` nul ; elle n’entre dans aucun payé par année', () => {
    const noPaymentDate = structuredClone(def);
    const pieces = (noPaymentDate.modules!.procurement as { pieces: { typeKey: string; paymentDateField?: string }[] }).pieces;
    delete pieces.find((p) => p.typeKey === 'facture')!.paymentDateField;
    const { l, summary } = r3(noPaymentDate);
    const line = summary.lines.find((x) => x.id === l.id)!;
    expect(line.linked).toMatchObject({ committed: 6000, actual: 3000, paid: 0, paidUnknownCount: 2, gap: { committed: null, paid: null } });
    expect(line.linked!.explanation).toContain('dont payé : non connu');
    // Facturé ne vaut jamais payé : le payé saisi (3 000) reste entier en « Année non connue », aucune rangée 2026 ni 2027 de payé.
    expect(line.actualByYear).toEqual([{ year: null, amount: 3000 }]);
    expect(line.linked!.sources.filter((x) => x.kind === 'invoice').every((x) => x.paidDate === null)).toBe(true);
  });

  it('facture datée mais non payée : rien au payé de l’année de sa date, rien au commandé par année', () => {
    const l = ligne();
    const f = item('facture', { ligne_budgetaire: l.id, montant: 1000, date_piece: '2026-12-01' });
    const line = projectBudget(def, [l, f], {}).lines[0]!;
    // D-335 : une facture liée, non payée : payé compté 0 (la saisie de 3 000 n'est plus comptée) ; aucune commande liée : le commandé saisi compte.
    expect(line.actual).toBe(0);
    expect(line.actualByYear).toEqual([]);
    expect(line.committed).toBe(6000);
    expect(line.committedByYear).toEqual([{ year: null, amount: 6000 }]);
    expect(line.linked!.counted).toEqual({ committed: false, paid: true });
  });

  it('D-335, cas limite de l’audit : 10 000 € commandés saisis et une commande liée de 12 000 € → total 12 000 €, dépassement signalé', () => {
    const l = ligne({ montant_engage: 10000, montant_realise: null });
    const c1 = item('commande', { ligne_budgetaire: l.id, montant: 12000, date_piece: '2026-03-10' });
    const s = projectBudget(def, [l, c1], {});
    expect(s.totals).toEqual({ planned: 10000, committed: 12000, actual: 0 });
    expect(s.lines[0]).toMatchObject({ committed: 12000, overruns: ['committed'] });
    expect(s.lines[0]!.linked).toMatchObject({ counted: { committed: true, paid: false }, entered: { committed: 10000, actual: null }, gap: { committed: -2000, paid: null } });
    expect(s.alerts.map((a) => a.message.replace(/[\u00a0\u202f]/g, ' '))).toEqual([
      'Dépassement : le total commandé (12 000,00 €) dépasse le total prévu (10 000,00 €) de 2 000,00 €.',
      'R-' + l.ref.slice(2) + ' « ' + l.title + ' » : commandé 12 000,00 € supérieur au prévu 10 000,00 €.',
      'R-' + l.ref.slice(2) + ' « ' + l.title + ' » : commandé d’après les pièces 12 000,00 €, saisi 10 000,00 € (écart 2 000,00 €). Les pièces sont comptées : corrigez la saisie ou reprenez le montant des pièces.',
    ]);
    // Geste « Reprendre le montant des pièces » : la saisie prend 12 000 €, l'alerte d'écart disparaît.
    const cfg = resolveFinanceConfig(def).config!.budget!.types.find((c) => c.typeKey === l.typeKey)!;
    const patch = alignWithPiecesFields(s.lines[0]!, cfg);
    expect(patch).toEqual({ [cfg.committedField!]: 12000 });
    const aligned = projectBudget(def, [{ ...l, fields: { ...l.fields, ...patch } }, c1], {});
    expect(aligned.alerts.filter((a) => a.kind === 'pieces_gap')).toEqual([]);
    expect(alignWithPiecesFields(aligned.lines[0]!, cfg)).toEqual({});
    // Aucun total ne diffère de la somme des pièces liées : la saisie de 10 000 € n'entre nulle part.
    expect(s.byState.reduce((n, g) => n + g.totals.committed, 0)).toBe(12000);
  });

  it('facture d’un type sans date de paiement : le payé saisi compte, avec une alerte qui le dit', () => {
    const noPaymentDate = structuredClone(def);
    const pieces = (noPaymentDate.modules!.procurement as { pieces: { typeKey: string; paymentDateField?: string }[] }).pieces;
    delete pieces.find((p) => p.typeKey === 'facture')!.paymentDateField;
    const { l, summary } = r3(noPaymentDate);
    expect(summary.lines.find((x) => x.id === l.id)).toMatchObject({ committed: 6000, actual: 3000 });
    expect(summary.alerts.map((a) => a.message.replace(/[\u00a0\u202f]/g, ' '))).toContain(
      `${l.ref} « ${l.title} » : payé non connu d’après les factures liées (type sans date de paiement) ; le payé saisi sur la ligne (3 000,00 €) est compté.`,
    );
  });

  it('`extra` écrit à la main sans part payée (avant 4c-3) : ni `paid`, ni écart ; sources rendues telles que reçues', () => {
    const l = ligne();
    const s = computeBudget(def, resolveFinanceConfig(def), [l], {}, { lines: { [l.id]: { committed: 900, sources: [{ itemId: 'x' }] } } });
    expect(s.lines[0]!.linked).toEqual({ committed: 900, actual: null, counted: { committed: false, paid: false }, entered: { committed: 6000, actual: 3000 }, sources: [{ itemId: 'x' }] });
  });
});
