/** D-1150 à D-1154 — TVA : conversion à la lecture, saisie et taux d'une fiche, TVA exacte, répartition, enveloppe, rejeu des dépassements. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { projectBudget } from '../../src/core/finance/project-budget';
import { incomeBalance } from '../../src/core/income';
import { computeProcurement, installmentsText, LAST_PAYMENT_FIELD, PAYMENTS_FIELD, resolveProcurementConfig } from '../../src/core/procurement';
import { invoicePay, writtenPayment } from '../../src/core/procurement/invoice-pay';
import { planMerge, type MergeInput } from '../../src/core/merge/item-merge';
import { shownAmounts } from '../../src/core/vat/shown';
import { typesWithTools } from '../../src/core/domain/tool-fields';
import { bareCurrency, convert, convertedItem, fineAmount, ITEM_VAT, itemVat, newAmount, vatMarks, PROJECT_VAT, projectSheetFields, trackedItems, vatOf, vatToolFields, withOwnVat, writtenAmount, type Vat } from '../../src/core/vat';

const HT: Vat = { tracked: 'ht', entered: 'ht', rate: 20 };
const TTC_IN: Vat = { tracked: 'ht', entered: 'ttc', rate: 20 };
const setting = (v: Vat): FieldValues => ({ [PROJECT_VAT.tracked]: v.tracked, [PROJECT_VAT.entered]: v.entered, [PROJECT_VAT.rate]: v.rate });

const f = (key: string, type = 'number', more = {}) => ({ key, label: key, type, ...more });
const type = (key: string, fields: unknown[]) => ({ key, label: key, prefix: key.slice(0, 3).toUpperCase(), workflow: 'w', traits: key === 'ligne' ? ['cost'] : [], fields });
const DEF = {
  key: 'essai.tva',
  projectFields: [f('enveloppe')],
  phases: [],
  views: [],
  links: [],
  workflows: [{ key: 'w', label: 'w', initial: 'a', states: [{ key: 'a', label: 'En cours', category: 'active' }, { key: 'z', label: 'Payée', category: 'done' }], transitions: [] }],
  objectTypes: [
    type('ligne', [f('prevu'), f('engage'), f('paye'), f('qte'), f('pu'), f('parts', 'text')]),
    type('commande', [f('montant'), f('ligne', 'reference', { refType: 'ligne' })]),
    type('article', [f('commande', 'reference', { refType: 'commande' }), f('qte'), f('pu')]),
    type('facture', [f('montant'), f('retenue'), f('ligne', 'reference', { refType: 'ligne' }), f('commande', 'reference', { refType: 'commande' }), f('payee', 'date'), f('rendue', 'date')]),
    type('marche', [f('initial')]),
    type('note', [f('nombre')]),
  ],
  modules: {
    finance: { budget: { types: [{ typeKey: 'ligne', plannedField: 'prevu', committedField: 'engage', actualField: 'paye', quantityField: 'qte', unitPriceField: 'pu', plannedSplitField: 'parts' }], currency: '€', envelopeField: 'enveloppe' } },
    procurement: {
      contracts: [{ typeKey: 'marche', initialAmountField: 'initial' }],
      pieces: [
        { typeKey: 'commande', kind: 'order', amountField: 'montant', budgetLineField: 'ligne' },
        { typeKey: 'facture', kind: 'invoice', amountField: 'montant', retentionField: 'retenue', retentionReleasedField: 'rendue', budgetLineField: 'ligne', orderField: 'commande', paymentDateField: 'payee' },
      ],
      orderLines: [{ typeKey: 'article', orderField: 'commande', quantityField: 'qte', unitPriceField: 'pu' }],
    },
  },
} as unknown as MethodDefinition;

let n = 0;
const item = (typeKey: string, fields: FieldValues, id = `i${++n}`): Item => ({ id, typeKey, ref: `R-${++n}`, title: id, state: 'a', phase: null, rank: n, rev: 1, fields, projectId: 'p', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', deletedAt: null, origin: { kind: 'manual' } }) as unknown as Item;
const buying = (items: Item[], vat: Vat | null) => computeProcurement(DEF, resolveProcurementConfig(DEF), items, '2026-06-01', undefined, vat);

describe('réglage du projet', () => {
  it('sans réglage, les mêmes éléments et les mêmes chiffres', () => {
    const items = [item('ligne', { prevu: 100, engage: 40 })];
    expect(trackedItems(DEF, items, null)).toBe(items);
    expect(vatOf({})).toBeNull();
    expect(vatOf({ [PROJECT_VAT.tracked]: 'ht' })).toBeNull();
    expect(projectBudget(DEF, items, {}).currency).toBe('€');
    expect(buying(items, null).payCurrency).toBeUndefined();
  });

  it('la mise en route dans la même base ne change aucun total ; elle dit seulement la base', () => {
    const items = [item('ligne', { prevu: 1000.01, engage: 333.33, paye: 12.5 })];
    const [before, after] = [projectBudget(DEF, items, { enveloppe: 900 }), projectBudget(DEF, items, { enveloppe: 900, ...setting(HT) })];
    expect(after.totals).toEqual(before.totals);
    expect(after.envelope?.value).toBe(900);
    expect(after.currency).toBe('€ HT');
  });

  it('montants TTC suivis en HT : lignes, enveloppe et totaux convertis, fiches intactes', () => {
    const items = [item('ligne', { prevu: 1200, engage: 600, paye: 120 })];
    const kept = structuredClone(items);
    const b = projectBudget(DEF, items, { enveloppe: 2400, ...setting(TTC_IN) });
    expect(b.totals).toEqual({ planned: 1000, committed: 500, actual: 100 });
    expect(b.envelope?.value).toBe(2000);
    expect(items).toEqual(kept);
  });

  it('la fiche du projet ne porte la TVA que si la méthode suit de l’argent', () => {
    expect(projectSheetFields(DEF).map((x) => x.key)).toEqual(['enveloppe', ...Object.values(PROJECT_VAT)]);
    const bare = { ...DEF, modules: {} } as MethodDefinition;
    expect(projectSheetFields(bare)).toBe(bare.projectFields);
    expect(vatToolFields(DEF, 'note')).toEqual([]);
    expect(vatToolFields(DEF, 'ligne').map((x) => x.key)).not.toContain(ITEM_VAT.amount);
    expect(vatToolFields(DEF, 'facture').map((x) => x.key)).toContain(ITEM_VAT.amount);
    expect(typesWithTools(DEF).find((t) => t.key === 'note')).toBe(DEF.objectTypes.find((t) => t.key === 'note'));
  });
});

describe('ce que dit une fiche', () => {
  it('saisie, taux et TVA exacte ; une TVA impossible laisse le taux compter', () => {
    expect(itemVat(HT, { [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.rate]: 5.5 })).toMatchObject({ entered: 'ttc', rate: 5.5, ratio: 1.055 });
    expect(itemVat(HT, { m: 1000, [ITEM_VAT.amount]: 120 }, 'm')).toMatchObject({ exact: 120, rate: 12, wrongAmount: false });
    // Saisi toutes taxes comprises : le taux se lit sur le montant hors taxes, donc sans la TVA (D-1327).
    expect(itemVat(HT, { m: 1120, [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.amount]: 120 }, 'm')).toMatchObject({ exact: 120, rate: 12, ratio: 1.12, wrongAmount: false });
    expect(itemVat(HT, { m: 120, [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.amount]: 120 }, 'm')).toMatchObject({ exact: null, wrongAmount: true });
    expect(itemVat(HT, { m: 1000, [ITEM_VAT.amount]: -5 }, 'm')).toMatchObject({ exact: null, rate: 20, wrongAmount: true });
    // Un avoir : montant et TVA négatifs vont ensemble.
    expect(itemVat(HT, { m: -1000, [ITEM_VAT.amount]: -200 }, 'm')).toMatchObject({ exact: -200, wrongAmount: false });
    expect(itemVat(HT, { m: 1000, [ITEM_VAT.rate]: 0 }, 'm').ratio).toBe(1);
  });

  it('un article reprend la saisie et le taux de sa commande', () => {
    const order = item('commande', { montant: 1055, [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.rate]: 5.5 });
    const s = buying([order, item('article', { commande: order.id, qte: 10, pu: 105.5 })], HT);
    expect(s.pieces[0]!.amount).toBe(1000);
    expect(s.orderLines[0]!.amount).toBe(1000);
  });

  it('pièces d’une ligne : comptées dans la base du suivi, chacune avec sa saisie', () => {
    const line = item('ligne', { prevu: 5000, engage: 0, paye: 0 });
    const items = [line, item('commande', { montant: 1000, ligne: line.id }), item('commande', { montant: 1200, ligne: line.id, [ITEM_VAT.entered]: 'ttc' })];
    expect(projectBudget(DEF, items, setting(HT)).totals.committed).toBe(2000);
    expect(projectBudget(DEF, items, setting({ ...HT, tracked: 'ttc' })).totals).toMatchObject({ planned: 6000, committed: 2400 });
  });

  it('la répartition par année suit, et sa somme reste celle du prévu', () => {
    const line = item('ligne', { prevu: 100, parts: '2026 : 33,33 ; 2027 : 33,33 ; 2028 : 33,34' });
    const out = convertedItem(DEF, { ...HT, tracked: 'ttc' }, line, 'ttc').fields;
    expect(out.prevu).toBe(120);
    const parts = String(out.parts).split(';').map((p) => Number(p.split(':')[1]));
    expect(Math.round(parts.reduce((a, b) => a + b, 0) * 100) / 100).toBe(120);
    expect(convertedItem(DEF, { ...HT, tracked: 'ttc' }, item('ligne', { prevu: 1, parts: 'plus tard' }), 'ttc').fields.parts).toBe('plus tard');
  });
});

describe('au centime', () => {
  it('une demi-unité ne se perd pas dans le calcul binaire', () => {
    expect(convertedItem(DEF, HT, item('ligne', { prevu: 3, [ITEM_VAT.rate]: 5.5 }), 'ttc').fields.prevu).toBe(3.17);
  });

  it('un montant réécrit se relit pareil, à tous les taux', () => {
    for (const rate of [0, 2.1, 5.5, 8.5, 10, 20, 100])
      for (const vat of [{ tracked: 'ht', entered: 'ttc', rate }, { tracked: 'ttc', entered: 'ht', rate }] as Vat[])
        for (let cents = 1; cents < 200_000; cents += 137) {
          const line = item('ligne', {});
          const written = writtenAmount(DEF, vat, line, cents / 100);
          expect(convertedItem(DEF, vat, { ...line, fields: { prevu: written } }, vat.tracked).fields.prevu).toBe(cents / 100);
        }
  });

  it('montant neuf, devise, et devise d’une méthode déjà en HT', () => {
    expect(newAmount(TTC_IN, 1000)).toBe(1200);
    expect(newAmount(null, 1000)).toBe(1000);
    expect(bareCurrency('€ HT')).toBe('€');
    expect(bareCurrency('k€')).toBe('k€');
    expect(fineAmount(convert(100.05, 'ttc', 'ht', 1.2))).toBe(83.375);
  });
});

describe('facture', () => {
  it('se paie en TTC, même suivie et écrite en HT', () => {
    const s = buying([item('facture', { montant: 1000, retenue: 50 })], HT);
    expect(s.payCurrency).toBe('€ TTC');
    expect(s.invoices[0]).toMatchObject({ toPay: 950, retention: 50, pay: { toPay: 1140, retention: 60, left: 1140 } });
  });
});

describe('après la relecture', () => {
  const paid = (fields: FieldValues, vat: Vat | null) => buying([item('facture', fields)], vat).invoices[0]!;
  it('une somme payée en TTC ne bouge plus quand le taux ou la base de la facture change', () => {
    const parts = { montant: 1000, [PAYMENTS_FIELD]: '2026-02-01 : 500 (600 TTC)' };
    expect(paid(parts, HT).pay).toMatchObject({ partPaid: 600, left: 600 });
    expect(paid({ ...parts, [ITEM_VAT.rate]: 10 }, HT).pay).toMatchObject({ partPaid: 600, left: 500 });
    expect(paid({ ...parts, [ITEM_VAT.entered]: 'ttc' }, HT).pay).toMatchObject({ partPaid: 600, left: 400 });
    // TVA plus gérée : la somme se lit dans la base de la facture.
    expect(paid(parts, null)).toMatchObject({ partPaid: 500, left: 500 });
  });

  it('une facture payée en deux fois n’est jamais dite trop payée, quel que soit le partage', () => {
    for (const vat of [HT, TTC_IN, { ...HT, rate: 5.5 }, { ...HT, tracked: 'ttc' as const }])
      for (let cents = 1001; cents < 60_000; cents += 379) {
        const fields = { montant: cents / 100 };
        const cfg = resolveProcurementConfig(DEF).config!.pieces![1]!;
        const all = invoicePay(cfg, fields, vat).toPay!;
        const first = Math.floor(all * 33.3) / 100;
        const text = (amount: number, date: string) => installmentsText([writtenPayment(cfg, fields, vat, { date, amount })]);
        const f = item('facture', { ...fields, payee: '2026-03-01', [PAYMENTS_FIELD]: text(first, '2026-02-01'), [LAST_PAYMENT_FIELD]: text(Math.round((all - first) * 100) / 100, '2026-03-01') });
        const s = buying([f], vat);
        expect(s.alerts.filter((a) => a.kind === 'paid_over_due')).toEqual([]);
        const p = s.pieces[0]!;
        expect(Math.round((s.invoices[0]!.partPaid + p.lastPaid!) * 100) / 100).toBe(s.invoices[0]!.toPay);
      }
  });

  it('les articles suivent la TVA exacte de leur commande', () => {
    const order = item('commande', { montant: 1000, [ITEM_VAT.amount]: 155 });
    const s = buying([order, item('article', { commande: order.id, qte: 10, pu: 100 })], { ...HT, tracked: 'ttc' });
    expect([s.pieces[0]!.amount, s.orders[0]!.linesTotal]).toEqual([1155, 1155]);
  });

  it('un dépassement déjà vu ne revient pas pour un centime de conversion', () => {
    const line = item('ligne', { prevu: 0, engage: 90.34, paye: 100.1, outil_depassement_traite: 9.76, outil_depassement_vu: true });
    const p = projectBudget(DEF, [line], setting(TTC_IN)).lines[0]!.paidOverrun!;
    expect(p).toMatchObject({ returned: false, seen: true });
  });

  it('la copie d’une fiche emporte sa TVA, et rien d’autre', () => {
    expect(vatMarks({ montant: 100, [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.rate]: 0, [ITEM_VAT.amount]: null })).toEqual({ [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.rate]: 0 });
  });

  it('la fusion ne prend la TVA de l’autre fiche qu’avec ses montants', () => {
    const merged = (kept: FieldValues) => {
      const side = (fields: FieldValues) => ({ item: item('facture', fields), labelIds: [], lists: [], comments: [], files: [], parts: [], hasTime: false, runsheetIds: [], bookings: [] }) as MergeInput['keep'];
      const def = { ...DEF, objectTypes: DEF.objectTypes.map((t) => (t.key === 'facture' ? { ...t, traits: [...t.traits, 'action' as const] } : t)) };
      const [keep, drop] = [side(kept), side({ montant: 1200, [ITEM_VAT.entered]: 'ttc' })];
      const r = planMerge({ def, items: [keep.item, drop.item], links: [], keep, drop, picks: {}, canPilot: true, dayOf: (at) => at.slice(0, 10) });
      return r.ok ? r.plan.fields : r;
    };
    expect(merged({})).toMatchObject({ montant: 1200, [ITEM_VAT.entered]: 'ttc' });
    expect(merged({ montant: 1200 })).not.toHaveProperty(ITEM_VAT.entered);
  });

  it('une répartition que le budget refuse ne devient pas lisible', () => {
    expect(convertedItem(DEF, TTC_IN, item('ligne', { prevu: 800, parts: '2026 : 8 00' }), 'ht').fields.parts).toBe('2026 : 8 00');
  });

  it('tout ce qui se voit est connu du masquage : HT, TTC, TVA, enveloppe et paiements', () => {
    const { amounts } = shownAmounts(DEF, HT, [item('facture', { montant: 950, [PAYMENTS_FIELD]: '2026-02-01 : 250 (300 TTC)' })], { enveloppe: 2000, ...setting(HT) });
    expect(amounts).toEqual(expect.arrayContaining([950, 1140, 190, 300, 840, 2400]));
  });
});

describe('ailleurs', () => {
  it('un élément qui part garde sa saisie et son taux ; sans TVA gérée, rien n’est ajouté', () => {
    const line = item('ligne', { prevu: 120 });
    expect(withOwnVat(DEF, setting(TTC_IN), line).fields).toEqual({ prevu: 120, [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.rate]: 20 });
    expect(withOwnVat(DEF, {}, line)).toBe(line);
  });

  it('l’argent à recevoir se compare au budget, dont la devise dit la base', () => {
    const income = { currency: '€', totals: { granted: 500, received: 100 } } as never;
    const b = projectBudget(DEF, [item('ligne', { prevu: 1200, paye: 120 })], setting(TTC_IN));
    expect(incomeBalance(income, b)).toMatchObject({ currency: '€ HT', spending: 1000 });
  });
});
