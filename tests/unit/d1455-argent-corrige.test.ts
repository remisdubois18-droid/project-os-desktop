/** D-1455 à D-1463 : une facture changée après un paiement, l'argent payé que le budget ne voit pas, et les alertes qui manquaient. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { projectBudget } from '../../src/core/finance/project-budget';
import { phasesMethod_1_16_0 as def } from '../../src/core/methods/builtin/phases-1.16.0';
import { acceptedNumber, computeProcurement, procurementCockpitFigures, procurementNoticeDeadlines, reduceProcurementSummary, resolveProcurementConfig, toPayText } from '../../src/core/procurement';
import { ProjectMoney } from '../../src/core/procurement/passage-warning';
import { amountFieldText, vatOf } from '../../src/core/vat';

const TODAY = '2026-12-31';
const VAT: FieldValues = { outil_tva_suivi: 'ht', outil_tva_saisie: 'ttc', outil_tva_taux: 20 };
let seq = 0;
const item = (typeKey: string, fields: FieldValues, state: string | null = null, more: Partial<Item> = {}): Item => {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `X-${String(seq).padStart(4, '0')}`, title: `Titre ${seq}`, state, fields, phase: null, origin: { kind: 'manual' }, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null, ...more } as Item;
};
/** Espaces insécables lus comme des espaces. */
const flat = <T,>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x).replace(/[\u00a0\u202f]/g, ' ')));
const buy = (items: Item[], project: FieldValues = {}) => {
  const s = computeProcurement(def, resolveProcurementConfig(def), items, TODAY, undefined, vatOf(project));
  return flat({ ...s, alerts: s.alerts.filter((a) => a.kind !== 'without_order') });
};
const budget = (items: Item[], project: FieldValues = {}) => flat(projectBudget(def, items, project));
const kinds = (items: Item[], project: FieldValues = {}) => buy(items, project).alerts.map((a) => a.kind);
const paid = (montant: number, solde: number, more: FieldValues = {}): FieldValues => ({ montant, date_paiement: '2026-11-02', outil_solde: `2026-11-02 : ${solde}`, ...more });
const line = (montant_prevu: number, state: string | null = null) => item('ligne_budgetaire', { montant_prevu }, state);
const cancelledLine = () => def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'ligne_budgetaire')!.workflow)!.states.find((s) => s.category === 'cancelled')!.key;

describe('D-1455 : facture augmentée après son paiement', () => {
  it('payée 10 000, portée à 12 000 : 2 000 à payer, 10 000 dans le payé du budget, une seule alerte', () => {
    const l = line(20_000);
    const f = item('facture', { ...paid(12_000, 10_000), date_echeance: '2026-12-01', ligne_budgetaire: l.id }, 'close');
    const s = buy([l, f]);
    expect(s.invoices[0]).toMatchObject({ paid: false, toPay: 12_000, partPaid: 10_000, left: 2000, lateDays: 30 });
    expect(s.pieces[0]).toMatchObject({ raised: true, paidDate: null, installments: [{ date: '2026-11-02', amount: 10_000 }] });
    expect(s.alerts).toEqual([{ level: 'danger', kind: 'paid_short', itemId: f.id, message: `${f.ref} « ${f.title} » : payée, mais il reste 2 000,00 € à payer : 10 000,00 € payés sur 12 000,00 €, échéance passée depuis le 01/12/2026.` }]);
    expect(budget([l, f]).totals.actual).toBe(10_000);
    expect(procurementCockpitFigures(s).toPay).toMatchObject({ count: 1, amount: 2000 });
  });
  it('sans retard, le reste se dit sans gravité forte ; il se rappelle à son échéance', () => {
    const f = item('facture', { ...paid(120, 100), date_echeance: '2027-01-02' }, 'close');
    expect(buy([f]).alerts).toMatchObject([{ level: 'warning', kind: 'paid_short' }]);
    expect(procurementNoticeDeadlines(def, [f], TODAY, null)).toMatchObject([{ date: '2027-01-02', title: `Reste à payer : ${f.title}` }]);
  });
  it('un centime d’arrondi, un montant inchangé ou baissé, une somme jamais écrite : rien n’est rouvert', () => {
    for (const fields of [paid(100.01, 100), paid(100, 100), paid(80, 100), { montant: 120, date_paiement: '2026-11-02' }, paid(120, 100, { outil_solde: '2026-10-01 : 100' })]) {
      const s = buy([item('facture', fields, 'close')]);
      expect(s.invoices[0]!.paid).toBe(true);
      expect(s.pieces[0]!.raised).toBeUndefined();
      expect(s.alerts.map((a) => a.kind)).not.toContain('paid_short');
    }
  });
  it('des paiements partiels avant le dernier : tous restent, à leur date', () => {
    const f = item('facture', paid(1500, 600, { outil_paiements: '2026-10-01 : 400' }), 'close');
    expect(buy([f]).invoices[0]).toMatchObject({ partPaid: 1000, left: 500 });
    expect(buy([f]).pieces[0]!.installments.map((x) => x.date)).toEqual(['2026-10-01', '2026-11-02']);
  });
  it('TVA gérée : le reste se lit en TTC, le budget dans sa base', () => {
    const l = line(20_000);
    // 10 000 € TTC payés, puis 12 000 € TTC facturés.
    const f = item('facture', { montant: 12_000, date_paiement: '2026-11-02', outil_solde: '2026-11-02 : 10000 (10000 TTC)', ligne_budgetaire: l.id }, 'close');
    const s = buy([l, f], VAT);
    expect(s.invoices[0]!.pay).toMatchObject({ toPay: 12_000, partPaid: 10_000, left: 2000, lastPaid: null });
    expect(s.alerts[0]!.message).toContain('il reste 2 000,00 € TTC à payer : 10 000,00 € TTC payés sur 12 000,00 € TTC');
    expect(budget([l, f], VAT).totals.actual).toBe(8333.33);
  });
});

describe('D-1456 : argent payé qui sort des totaux', () => {
  it('ligne de budget annulée avec une facture payée', () => {
    const l = line(2000, cancelledLine());
    const f = item('facture', paid(1200, 1200, { ligne_budgetaire: l.id }), 'close');
    const s = budget([line(500), l, f]);
    expect(s.totals.actual).toBe(0);
    expect(s.alerts).toEqual([{ level: 'warning', itemId: l.id, kind: 'paid_line_cancelled', itemIds: [f.id], message: `${l.ref} « ${l.title} » est annulée, mais 1 facture liée est payée : 1 200,00 € ne comptent pas dans le payé.` }]);
    expect(budget([line(500), line(100, cancelledLine())]).alerts).toEqual([]);
  });
  it('facture annulée après un paiement partiel : dite au budget et dans les achats', () => {
    const l = line(2000);
    const f = item('facture', { montant: 1000, outil_paiements: '2026-10-01 : 300', ligne_budgetaire: l.id }, 'annulee');
    expect(budget([l, f]).alerts).toMatchObject([{ kind: 'paid_cancelled', itemIds: [f.id], message: '1 facture annulée a déjà un paiement : 300,00 € ne comptent pas dans le payé.' }]);
    expect(budget([l, f]).totals.actual).toBe(0);
    expect(buy([l, f]).alerts).toMatchObject([{ kind: 'paid_cancelled', message: expect.stringContaining('annulée, alors que 300,00 € sont déjà payés') }]);
    expect(buy([item('facture', { montant: 1000 }, 'annulee')]).alerts).toEqual([]);
  });
  it('sans ligne : une alerte dès qu’il y a une enveloppe, une remarque sinon', () => {
    const f = item('facture', paid(900, 900), 'close');
    expect(budget([f], { enveloppe_budgetaire: 5000 }).alerts).toMatchObject([{ kind: 'unattached', itemIds: [f.id] }]);
    const quiet = budget([f]);
    expect(quiet.alerts).toEqual([]);
    expect(quiet.remarks).toEqual([{ message: '1 facture payée n’est rattachée à aucune ligne du budget : 900,00 € ne comptent pas dans le payé.', itemIds: [f.id] }]);
  });
  it('la fenêtre du statut le dit avant d’annuler', () => {
    const l = line(2000);
    const typed = item('ligne_budgetaire', { montant_prevu: 100, montant_realise: 40 });
    const f = item('facture', paid(1200, 1200, { ligne_budgetaire: l.id }), 'close');
    const part = item('facture', { montant: 1000, outil_paiements: '2026-10-01 : 300' }, 'bon_a_payer');
    const empty = item('facture', { montant: 1000 }, 'bon_a_payer');
    const money = new ProjectMoney(def, {}, TODAY, () => [l, typed, f, part, empty]);
    const said = (i: Item) => flat(money.warning(i, 'cancelled'));
    expect(said(l)).toBe('1 200,00 € sont déjà payés sur cette ligne. Annulée, elle ne comptera plus dans le budget.');
    expect(said(typed)).toContain('40,00 € sont déjà payés');
    expect(said(part)).toBe('300,00 € sont déjà payés sur cette facture. Annulée, elle ne comptera plus dans le payé.');
    expect(said(f)).toContain('1 200,00 €');
    for (const [i, to] of [[empty, 'cancelled'], [empty, 'done'], [l, 'done'], [part, 'active'], [item('tache', {}), 'cancelled']] as const) expect(money.warning(i, to)).toBeNull();
  });
});

describe('D-1457 : tableau de bord', () => {
  it('le reste à payer des factures à payer, celles à vérifier à part', () => {
    const items = [
      item('facture', { montant: 1000, outil_paiements: '2026-10-01 : 400' }, 'bon_a_payer'),
      item('facture', { montant: 5000 }, 'en_cours'),
      item('facture', paid(70, 70), 'close'),
      item('facture', { montant: 30 }, 'annulee'),
    ];
    const f = procurementCockpitFigures(buy(items));
    expect(f.toPay).toMatchObject({ count: 1, amount: 600, toCheck: 1 });
    expect(flat(toPayText(f.toPay!, f.currency))).toBe('1 (600,00 € ; 1 à vérifier)');
    expect(toPayText({ count: 0, amount: 0, toCheck: 0 }, '€')).toBe('0');
    expect(toPayText({ count: 2, amount: 12, toCheck: 0, currency: '€ TTC' }, '€ HT')).toBe('2 (12,00 € TTC)');
  });
});

describe('D-1459 : HT ou TTC à côté de chaque montant à remplir', () => {
  const field = (type: string, key: string) => def.objectTypes.find((t) => t.key === type)!.fields.find((f) => f.key === key)!;
  const told = (type: string, key: string, project: FieldValues, fields: FieldValues = {}, items: Item[] = []) => amountFieldText(def, vatOf(project), { typeKey: type, fields }, items, field(type, key));
  it('l’unité se lit, et l’aide qui disait le contraire se tait', () => {
    expect(field('facture', 'montant').description).toContain('ne convertit rien');
    expect(told('facture', 'montant', VAT)).toMatchObject({ label: `${field('facture', 'montant').label} (€ TTC)` });
    expect(told('facture', 'montant', VAT).description).toBeUndefined();
    expect(told('ligne_budgetaire', 'montant_prevu', { ...VAT, outil_tva_saisie: 'ht' }).label).toMatch(/ \(€ HT\)$/);
  });
  it('un article suit sa commande ; une facture qui a sa propre saisie la garde', () => {
    const order = item('commande', { montant: 10, outil_tva_saisi: 'ht' });
    expect(told('ligne_commande', 'prix_unitaire', VAT, { commande: order.id }, [order]).label).toMatch(/\(€ HT\)$/);
    expect(told('facture', 'montant', VAT, { outil_tva_saisi: 'ht' }).label).toMatch(/\(€ HT\)$/);
  });
  it('sans TVA gérée, ou pour autre chose qu’un montant, le champ reste tel quel', () => {
    expect(told('facture', 'montant', {})).toBe(field('facture', 'montant'));
    expect(told('facture', 'numero_facture', VAT)).toBe(field('facture', 'numero_facture'));
  });
});

describe('D-1460 : ce qui reste à payer hors du budget', () => {
  const remark = (items: Item[], project: FieldValues = {}) => budget([line(100), ...items], project).remarks;
  it('une commande passée et une facture sans commande', () => {
    const o = item('commande', { montant: 20_000 }, 'en_cours');
    const f = item('facture', { montant: 10_000 }, 'bon_a_payer');
    expect(remark([o, f])).toEqual([{ message: '1 commande et 1 facture à payer ne sont rattachées à aucune ligne du budget : il y reste 30 000,00 € à payer.', itemIds: [o.id, f.id] }]);
    expect(remark([o])![0]!.message).toBe('1 commande n’est rattachée à aucune ligne du budget : il y reste 20 000,00 € à payer.');
  });
  it('rien ne se compte deux fois', () => {
    const o = item('commande', { montant: 1000 }, 'en_cours');
    const l = line(5000);
    const bill = (montant: number, more: FieldValues = {}, state = 'bon_a_payer') => item('facture', { montant, commande: o.id, ...more }, state);
    const rest = (items: Item[]) => remark([l, o, ...items])?.[0]?.message.match(/reste (.*) à payer/)?.[1];
    expect(rest([])).toBe('1 000,00 €');
    expect(rest([bill(400)])).toBe('1 000,00 €');
    expect(rest([bill(400, { date_paiement: '2026-10-01' }, 'close')])).toBe('600,00 €');
    expect(rest([bill(1300)])).toBe('1 300,00 €');
    // Payée en entier : l'alerte du payé suffit.
    expect(rest([bill(1000, { date_paiement: '2026-10-01' }, 'close')])).toBeUndefined();
    // Une facture qui a sa propre ligne est déjà dans le budget.
    expect(rest([bill(700, { ligne_budgetaire: l.id })])).toBe('300,00 €');
    // Commande close : seul ce qui est facturé reste attendu.
    expect(remark([item('commande', { montant: 1000 }, 'close')])).toBeUndefined();
  });
  it('ni une commande pas encore passée, ni une facture à vérifier, ni un élément annulé ou rattaché', () => {
    const l = line(5000);
    const o = item('commande', { montant: 1000, ligne_budgetaire: l.id }, 'en_cours');
    expect(remark([item('commande', { montant: 1000 }, 'accordee'), item('commande', { montant: 1000 }, 'annulee'), item('facture', { montant: 10 }, 'en_cours'), l, o, item('facture', { montant: 10, commande: o.id }, 'bon_a_payer')])).toBeUndefined();
  });
  it('un budget pas encore ouvert ne dit rien', () => expect(budget([item('commande', { montant: 1000 }, 'en_cours')]).remarks).toBeUndefined());
});

describe('D-1461 : la même facture écrite deux fois', () => {
  const lumen = item('fournisseur', {}, null, { title: 'Lumen' });
  const lumen2 = item('fournisseur', {}, null, { title: 'LUMEN ' });
  const other = item('fournisseur', {}, null, { title: 'Arcade' });
  const bill = (numero_facture: string | null, fournisseur: Item | null, more: Partial<Item> = {}, state = 'bon_a_payer', fields: FieldValues = {}) =>
    item('facture', { montant: 100, numero_facture, ...(fournisseur ? { fournisseur: fournisseur.id } : {}), ...fields }, state, more);
  const twins = (items: Item[]) => {
    const s = buy([lumen, lumen2, other, ...items]);
    return { alerts: s.alerts.filter((a) => a.kind === 'same_number').map((a) => a.itemId), same: Object.fromEntries(s.invoices.filter((f) => f.sameNumber).map((f) => [f.id, f.sameNumber])) };
  };
  it('même numéro, même fournisseur : une alerte sur la seconde, le rappel sur les deux', () => {
    const [a, b] = [bill('F-77', lumen), bill(' f-77', lumen2)];
    expect(twins([a, b])).toEqual({ alerts: [b.id], same: { [a.id]: [b.id], [b.id]: [a.id] } });
  });
  it('une facture que la personne ne peut pas lire n’est pas citée', () => {
    const [a, b] = [bill('F-77', lumen), bill('F-77', lumen)];
    const seen = reduceProcurementSummary(buy([lumen, a, b]), (id) => id !== a.id);
    expect(seen.invoices.map((f) => f.sameNumber)).toEqual([undefined]);
  });
  it('un fournisseur non écrit laisse le doute ; un autre fournisseur, un avoir ou une facture annulée, non', () => {
    expect(twins([bill('F-77', lumen), bill('F-77', null)]).alerts).toHaveLength(1);
    expect(twins([bill('F-77', lumen), bill('F-77', other), bill('F-77', lumen, {}, 'annulee'), bill('F-77', lumen, {}, 'bon_a_payer', { montant: -100, outil_avoir: true }), bill('F-78', lumen), bill('', lumen), bill(null, lumen)]).alerts).toEqual([]);
  });
  it('sans fournisseur écrit, celui de la commande vaut', () => {
    const o = item('commande', { montant: 10, fournisseur: other.id }, 'en_cours');
    expect(twins([o, bill('F-77', lumen), bill('F-77', null, {}, 'bon_a_payer', { commande: o.id })]).alerts).toEqual([]);
  });
  it('le titre d’une facture lue porte son numéro', () => {
    expect(twins([bill('F-77', lumen), bill(null, lumen, { title: 'Facture F-77' })]).alerts).toHaveLength(1);
    expect(twins([bill(null, lumen, { title: 'Facture écrans' }), bill(null, lumen, { title: 'Facture écrans' })]).alerts).toEqual([]);
  });
  it('écarté par une personne, le doublon ne revient pas, sauf avec un autre numéro ou une troisième facture', () => {
    const [a, b] = [bill('F-77', lumen), bill('F-77', lumen)];
    Object.assign(b.fields, acceptedNumber(def, b));
    expect(twins([a, b])).toEqual({ alerts: [], same: {} });
    const c = bill('F-77', lumen);
    expect(twins([a, b, c])).toEqual({ alerts: [c.id], same: { [a.id]: [c.id], [c.id]: [a.id] } });
    b.fields.numero_facture = 'F-78';
    expect(twins([a, b, bill('F-78', lumen)]).alerts).toHaveLength(1);
  });
  it('rappelé avant de passer à « Payée » depuis la fiche', () => {
    const [a, b] = [bill('F-77', lumen), bill('F-77', lumen)];
    const money = new ProjectMoney(def, {}, TODAY, () => [lumen, a, b]);
    expect(money.warning(a, 'done')).toBe(`Même numéro que ${b.ref}. Vérifiez que ce n’est pas la même facture avant de payer.`);
  });
});

describe('D-1462 : acompte trop grand, commande annulée', () => {
  it('l’acompte dépasse la facture de 500 €', () => {
    const f = item('facture', { montant: 1000, acompte_deduit: 1500 }, 'bon_a_payer');
    expect(buy([f]).alerts).toMatchObject([{ kind: 'deposit_over', message: expect.stringContaining('l’acompte à déduire dépasse la facture de 500,00 €') }]);
    expect(kinds([item('facture', { montant: 1000, acompte_deduit: 1000 }, 'bon_a_payer')])).toEqual([]);
  });
  it('une facture payée sur une commande annulée, sauf si l’argent est revenu', () => {
    const o = item('commande', { montant: 200 }, 'annulee');
    const f = item('facture', paid(200, 200, { commande: o.id }), 'close');
    expect(kinds([o, f])).toEqual(['paid_on_cancelled']);
    expect(kinds([o, item('facture', { montant: 200, commande: o.id }, 'bon_a_payer')])).not.toContain('paid_on_cancelled');
    expect(kinds([o, f, item('facture', { montant: -200, outil_avoir: true, commande: o.id, date_paiement: '2026-12-01' }, 'close')])).toEqual([]);
  });
});

describe('relecture du 31/12', () => {
  const inv = (fields: FieldValues, state = 'close') => item('facture', fields, state);
  const openOf = (items: Item[], project: FieldValues = {}) => (budget([line(1), ...items], project).remarks ?? []).map((r) => r.message);
  const credit = (montant: number, more: FieldValues = {}) => inv({ montant, outil_avoir: true, date_paiement: '2026-11-05', ...more });

  it('commande sans ligne : avoir, pénalités, retenue et arrondis de TVA ne laissent pas de faux reste', () => {
    const bc = item('commande', { montant: 1000 }, 'en_cours');
    expect(openOf([bc, inv({ montant: 1000, date_paiement: '2026-11-02', commande: bc.id }), credit(-200, { commande: bc.id })])).toEqual([]);
    const own = line(5000);
    expect(openOf([own, bc, inv({ montant: 1000, date_paiement: '2026-11-02', commande: bc.id, ligne_budgetaire: own.id }), credit(-200, { commande: bc.id, ligne_budgetaire: own.id })])).toEqual([]);
    expect(openOf([bc, inv({ montant: 1000, penalites: 100, date_paiement: '2026-11-02', commande: bc.id })])).toEqual([]);
    expect(openOf([inv({ montant: 1000, retenue_garantie: 50, date_paiement: '2026-11-02' })])).toEqual([]);
    const small = item('commande', { montant: 100.24 }, 'en_cours');
    expect(openOf([small, ...Array.from({ length: 7 }, () => inv({ montant: 14.32, date_paiement: '2026-11-02', commande: small.id }))], VAT)).toEqual([]);
    // Commande terminée : un avoir réglé à part ne laisse rien à payer.
    const closed = item('commande', { montant: 1000 }, 'close');
    expect(openOf([own, closed, inv({ montant: 1000, date_paiement: '2026-11-02', commande: closed.id, ligne_budgetaire: own.id }), credit(-200, { commande: closed.id })])).toEqual([]);
    // Un vrai reste se dit toujours.
    expect(openOf([bc, inv({ montant: 400, date_paiement: '2026-11-02', commande: bc.id })])).toEqual(['1 commande n’est rattachée à aucune ligne du budget : il y reste 600,00 € à payer.']);
  });
  it('commande annulée et avoir du même montant : un centime d’arrondi ne laisse pas d’alerte', () => {
    const bc = item('commande', { montant: 100 }, 'annulee');
    const two = [1, 2].map(() => inv({ montant: 33.33, date_paiement: '2026-11-02', commande: bc.id }));
    expect(kinds([bc, ...two, credit(-66.66, { commande: bc.id })], VAT)).not.toContain('paid_on_cancelled');
    expect(kinds([bc, ...two], VAT)).toContain('paid_on_cancelled');
  });
  it('les rappels lisent la TVA du projet', () => {
    const titles = (f: Item, project: FieldValues) => procurementNoticeDeadlines(def, [f], TODAY, null, [], project).map((d) => d.title);
    const ht = { outil_tva_suivi: 'ht', outil_tva_saisie: 'ht', outil_tva_taux: 20 };
    // Payée 1 200 € TTC sur 1 000 € HT, puis écrite en TTC : rien ne reste.
    const paid = inv({ montant: 1200, outil_tva_saisi: 'ttc', date_paiement: '2026-11-02', outil_solde: '2026-11-02 : 1000 (1200 TTC)', date_echeance: '2027-01-02' });
    expect(titles(paid, ht)).toEqual([]);
    // Payée 1 100 € TTC à 10 %, puis passée à 20 % : il reste 100 €.
    const raised = inv({ montant: 1000, date_paiement: '2026-11-02', outil_solde: '2026-11-02 : 1000 (1100 TTC)', date_echeance: '2027-01-02' });
    expect(titles(raised, ht)).toEqual([`Reste à payer : ${raised.title}`]);
  });
  it('numéros : la ponctuation et « N° » ne comptent pas, un texte sans chiffre n’en est pas un', () => {
    const lumen = item('fournisseur', {});
    const same = (a: string, b: string) => kinds([lumen, ...[a, b].map((numero_facture) => inv({ montant: 10, numero_facture, fournisseur: lumen.id }, 'bon_a_payer'))]).includes('same_number');
    for (const [a, b] of [['F77', 'F-77'], ['N° F-77', 'f 77'], ['2026/118', '2026-118']] as const) expect([a, b, same(a, b)]).toEqual([a, b, true]);
    for (const [a, b] of [['?', '?'], ['-', '-'], ['à venir', 'à venir'], ['F-77', 'F-78'], ['2026-1-12', '2026-11-2'], ['1/26', '12/6']] as const) expect([a, b, same(a, b)]).toEqual([a, b, false]);
  });
  it('un acompte trop grand ne baisse pas le total dû aux autres factures', () => {
    const bills = [inv({ montant: 1000 }, 'bon_a_payer'), inv({ montant: 1000 }, 'bon_a_payer'), inv({ montant: 1000, acompte_deduit: 1500 }, 'bon_a_payer')];
    expect(procurementCockpitFigures(buy(bills)).toPay).toMatchObject({ amount: 2000 });
  });
});
