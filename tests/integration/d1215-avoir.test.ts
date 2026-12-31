/** D-1215 — l'avoir d'un fournisseur : une facture en moins, reliée à la sienne, comptée partout, réglée comme elle. Méthode « par phases » fournie. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { toolFieldDef } from '../../src/core/domain/tool-fields';
import { findType } from '../../src/core/domain/method-model';
import { planSheetSync } from '../../src/core/connectors';
import { buildPlan, readTable } from '../../src/core/imports';
import { boardContentFromSource } from '../../src/core/domain/board-copy';
import { addCreditNote, creditNoteFields, CREDIT_FIELD, leftOnInvoice, payInvoice, paymentMention, payPart, priceCredits, typeForItem, type GestureCall } from '../../src/core/procurement';
import { ITEM_VAT, PROJECT_VAT, vatOf } from '../../src/core/vat';
import { testEnv, type TestEnv } from '../helpers/backend';
import { passerCommande } from '../helpers/achats';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let def: MethodDefinition;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Avoirs' });
  projectId = (await app.call('projects.create', { name: 'Écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0' })).id;
  def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.16.0' })).definition;
});
afterEach(() => env.cleanup());

const call = ((m: string, q: unknown) => app.call(m as never, q as never)) as unknown as GestureCall;
const get = (id: string): Promise<Item> => app.call('items.get', { id });
const make = (typeKey: string, fields: FieldValues): Promise<Item> => app.call('items.create', { projectId, typeKey, title: typeKey, fields });
const cfg = () => (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.typeKey === 'facture')!;
const summary = () => app.call('procurement.summary', { projectId });
const budget = () => app.call('finance.budget', { projectId });
const vat = async () => vatOf((await app.call('projects.get', { id: projectId })).project.fields);
const approve = async (id: string): Promise<Item> => app.call('items.transition', { id, rev: (await get(id)).rev, to: 'bon_a_payer' });

it('un avoir garde la commande, le marché et la ligne de la facture, et vient en moins partout', async () => {
  const line = await make('ligne_budgetaire', { montant_prevu: 1000 });
  const contract = await make('marche', { montant_initial: 1000 });
  const order = await make('commande', { montant: 1000, marche: contract.id, ligne_budgetaire: line.id });
  const invoice = await make('facture', { montant: 1000, commande: order.id, marche: contract.id, ligne_budgetaire: line.id, date_piece: '2026-02-01', acompte_deduit: 50 });
  await approve(invoice.id);
  await payInvoice(call, def, cfg(), await get(invoice.id), 950, '2026-02-10');
  const made = await addCreditNote(call, projectId, cfg(), await get(invoice.id), { title: 'Avoir AV-1', amount: 200, date: '2026-03-01' });
  expect(made.fields).toEqual({ montant: -200, net_a_payer: -200, commande: order.id, marche: contract.id, ligne_budgetaire: line.id, date_piece: '2026-03-01', [CREDIT_FIELD]: true });
  let s = await summary();
  const row = s.pieces.find((p) => p.id === made.id)!;
  expect(row).toMatchObject({ credit: true, typeLabel: 'Avoir', amount: -200, net: -200, withoutOrder: false });
  expect(paymentMention(row!, new Set(['facture']))).toBe('Pas encore réglé');
  expect(paymentMention({ ...row!, paidDate: '2026-12-01' }, new Set(['facture']))).toBe('Réglé le 01/12/2026');
  expect(s.invoices.find((f) => f.id === made.id)).toMatchObject({ toPay: -200, left: -200, paid: false });
  expect(s.contracts[0]).toMatchObject({ invoiced: 750 });
  // Comme une facture : rien n'est rendu tant que l'avoir n'est pas réglé.
  expect((await budget()).lines[0]).toMatchObject({ actual: 950 });
  // Réglé en une fois : la date suffit, aucune somme n'est notée à part.
  await approve(made.id);
  await payInvoice(call, def, cfg(), await get(made.id), -200, '2026-03-05');
  s = await summary();
  expect(s.invoices.find((f) => f.id === made.id)).toMatchObject({ paid: true });
  expect((await get(made.id)).state).toBe('close');
  expect(s.alerts.filter((a) => a.itemId === made.id)).toEqual([]);
  expect((await budget()).lines[0]).toMatchObject({ actual: 750 });
  // Relié à sa facture, qui ne change pas.
  expect((await app.call('links.list', { projectId })).map((l) => [l.fromId, l.toId, l.kind])).toEqual([[made.id, invoice.id, 'relates']]);
  expect((await get(invoice.id)).fields.montant).toBe(1000);
});

it('le signe suit la marque : une facture ordinaire refuse le moins, un avoir refuse le plus', async () => {
  await expect(make('facture', { montant: -200 })).rejects.toMatchObject({ code: 'VALIDATION' });
  await expect(make('facture', { montant: 200, [CREDIT_FIELD]: true })).rejects.toMatchObject({ code: 'VALIDATION' });
  await expect(make('commande', { montant: 200, [CREDIT_FIELD]: true })).rejects.toMatchObject({ code: 'VALIDATION' });
  const made = await addCreditNote(call, projectId, cfg(), null, { title: 'Avoir', amount: 80 });
  const put = async (fields: FieldValues) => app.call('items.update', { id: made.id, rev: (await get(made.id)).rev, fields });
  await expect(put({ montant: 90 })).rejects.toMatchObject({ code: 'VALIDATION' });
  // Retirer la marque seule laisserait une facture négative.
  await expect(put({ [CREDIT_FIELD]: null })).rejects.toMatchObject({ code: 'VALIDATION' });
  expect((await put({ montant: -90 })).fields.montant).toBe(-90);
  expect((await put({ [CREDIT_FIELD]: null, montant: 90 })).fields).toEqual({ montant: 90, net_a_payer: 90 });
  expect(toolFieldDef(CREDIT_FIELD)?.label).toBe('Avoir');
});

/** Ligne, commande et facture payée du même montant ; `credit` y ajoute un avoir, réglé ou non. */
async function bought(amount: number) {
  const line = await make('ligne_budgetaire', { montant_prevu: amount });
  const order = await make('commande', { montant: amount, ligne_budgetaire: line.id });
  await passerCommande(call as never, order.id);
  const bill = async (montant: number, date?: string) => {
    const made = await make('facture', { montant, commande: order.id, ligne_budgetaire: line.id });
    if (date) {
      await approve(made.id);
      await payInvoice(call, def, cfg(), await get(made.id), montant, date);
    }
    return made;
  };
  const credit = async (invoice: Item, sum: number, date?: string) => {
    const made = await addCreditNote(call, projectId, cfg(), await get(invoice.id), { title: 'Avoir', amount: sum });
    if (date) {
      await approve(made.id);
      await payInvoice(call, def, cfg(), await get(made.id), -sum, date);
    }
    return made;
  };
  const row = async () => (await budget()).lines.find((l) => l.id === line.id)!;
  return { line, order, bill, credit, row };
}

it('un avoir qui baisse le prix n’est ni attendu ni à payer : le coût final baisse, le commandé montré reste', async () => {
  const { bill, credit, row, order } = await bought(1000);
  const invoice = await bill(500, '2026-02-10');
  const made = await credit(invoice, 100);
  // Pas encore réglé : 500 payés, il reste 500 à payer moins 100 à recevoir.
  expect(await row()).toMatchObject({ committed: 1000, actual: 500, toPay: 400, forecast: 900, credited: 100, estimateSource: 'committed', forecastVariance: 100 });
  await approve(made.id);
  await payInvoice(call, def, cfg(), await get(made.id), -100, '2026-03-05');
  expect(await row()).toMatchObject({ committed: 1000, actual: 400, toPay: 500, forecast: 900 });
  await bill(500, '2026-04-10');
  expect(await row()).toMatchObject({ committed: 1000, actual: 900, toPay: 0, forecast: 900, paidOverrun: null });
  const b = await budget();
  expect(b.alerts).toEqual([]);
  expect(b.outlook!.explanations.find((e) => e.key === 'to_pay')!.text).toContain('sans les avoirs reçus (100,00');
  expect((await summary()).orders!.find((o) => o.id === order.id)).toMatchObject({ invoicedShare: 1 });
});

it('un avoir qui annule sa facture laisse la commande à facturer ; la facture refaite compte en entier', async () => {
  const { bill, credit, row, order } = await bought(1000);
  await credit(await bill(1000, '2026-02-10'), 1000, '2026-02-20');
  expect(await row()).toMatchObject({ actual: 0, toPay: 1000, forecast: 1000 });
  expect((await summary()).orders!.find((o) => o.id === order.id)).toMatchObject({ invoicedShare: 0 });
  await bill(1000, '2026-03-10');
  expect(await row()).toMatchObject({ actual: 1000, toPay: 0, forecast: 1000 });
  expect((await summary()).orders!.find((o) => o.id === order.id)).toMatchObject({ invoicedShare: 1 });
});

it('un avoir sur une facture trop élevée, puis le reste facturé : rien ne manque au coût final', async () => {
  const { bill, credit, row } = await bought(1000);
  await credit(await bill(600, '2026-02-10'), 100, '2026-02-20');
  await bill(500);
  expect(await row()).toMatchObject({ actual: 500, toPay: 500, forecast: 1000 });
});

it('quels avoirs baissent le prix', () => {
  const bill = (amount: number, orderId: string | null = 'a') => ({ amount, credit: amount < 0, orderId });
  expect(priceCredits([])).toBe(0);
  expect(priceCredits([bill(1000), bill(-100), bill(-50)])).toBe(150);
  expect(priceCredits([bill(1000), bill(-1000), bill(-1000)])).toBe(1000);
  expect(priceCredits([bill(1000, 'a'), bill(-1000, 'b')])).toBe(1000);
  expect(priceCredits([bill(83.33), bill(-83.34)])).toBe(0);
});

it('commande ou ligne à la corbeille : l’avoir s’ajoute sans elles, et cela se dit', async () => {
  const { bill, order, line } = await bought(300);
  const invoice = await get((await bill(300)).id);
  for (const id of [order.id, line.id]) await app.call('items.delete', { id, rev: (await get(id)).rev });
  const made = await addCreditNote(call, projectId, cfg(), invoice, { title: 'Avoir', amount: 50 });
  expect(made.fields).toEqual({ montant: -50, net_a_payer: -50, [CREDIT_FIELD]: true });
  expect(leftOnInvoice(cfg(), invoice, made)).toEqual(['commande', 'ligne_budgetaire']);
});

it('commande ou ligne effacée pour de bon : pareil', async () => {
  const { bill, order, line } = await bought(300);
  const invoice = await get((await bill(300)).id);
  for (const id of [order.id, line.id]) {
    await app.call('items.delete', { id, rev: (await get(id)).rev });
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id }] });
    await expect(get(id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  }
  const made = await addCreditNote(call, projectId, cfg(), invoice, { title: 'Avoir', amount: 50 });
  expect(made.fields).toEqual({ montant: -50, net_a_payer: -50, [CREDIT_FIELD]: true });
});

it('une date de paiement à venir, écrite dans la fiche, est signalée', async () => {
  const { bill, credit } = await bought(300);
  const invoice = await bill(300);
  await app.call('items.update', { id: invoice.id, rev: (await get(invoice.id)).rev, fields: { date_paiement: '2999-01-01' } });
  const made = await credit(invoice, 50);
  await app.call('items.update', { id: made.id, rev: (await get(made.id)).rev, fields: { date_paiement: '2999-01-01' } });
  const ahead = (await summary()).alerts.filter((a) => a.kind === 'paid_ahead');
  expect(ahead.map((a) => a.itemId)).toEqual([invoice.id, made.id]);
  expect(ahead[0]!.message).toContain('payée le 01/01/2999, une date à venir');
  expect(ahead[1]!.message).toContain('réglé le 01/01/2999');
});

it('la liste des factures relue depuis un fichier garde l’avoir, avec son signe', async () => {
  const { bill, credit } = await bought(300);
  const invoice = await bill(300);
  const made = await credit(invoice, 50);
  const items = await app.call('items.list', { projectId });
  const type = findType(def, 'facture')!;
  const label = type.fields.find((f) => f.key === 'montant')!.label;
  const table = (amount: string) => readTable([['Référence', 'Titre', label], [invoice.ref, invoice.title, '300'], [made.ref, made.title, amount]].map((r) => r.join(';')).join('\n'), ';');
  const read = (amount: string) => buildPlan({ table: table(amount), def, type, existing: items, currentPhase: null, settings: { mapping: ['ref', 'title', 'field:montant'] }, fileName: 'factures.csv' }).rows.map((r) => [r.status, r.errors.length, r.patch]);
  expect(read('-50')).toEqual([['unchanged', 0, {}], ['unchanged', 0, {}]]);
  expect(read('-80')[1]).toEqual(['update', 0, { montant: -80 }]);
  expect(read('80')[1]).toEqual(['error', 1, {}]);
  const synced = (amount: string) =>
    planSheetSync({ def, type, config: { typeKey: 'facture', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }, { target: 'field:montant', column: label, master: 'file' }] }, table: table(amount), items, links: [], first: true, choices: {}, projectWritable: true, fileName: 'factures.csv', currentPhase: null }).rows.map((r) => [r.status, r.errors.length]);
  expect(synced('-50').map((r) => r[1])).toEqual([0, 0]);
  expect(synced('-80')).toEqual([synced('-50')[0], ['update', 0]]);
  expect(synced('80')[1]).toEqual(['error', 1]);
});

it('une proposition change le montant d’un avoir avec son signe ; un tableau copié avec ses cartes le garde', async () => {
  const made = await addCreditNote(call, projectId, cfg(), null, { title: 'Avoir', amount: 50 });
  const propose = (montant: number) => app.call('proposals.create', { projectId, sourceKind: 'extension', sourceExcerpt: 'Extension « essai » 1.0.0', kind: 'update', itemId: made.id, baseRev: made.rev, payload: { fields: { montant } } } as never);
  await expect(propose(70)).rejects.toMatchObject({ code: 'VALIDATION' });
  const { item } = await app.call('proposals.accept', { id: ((await propose(-70)) as { id: string }).id });
  expect(item.fields).toMatchObject({ montant: -70, [CREDIT_FIELD]: true });
  const none = new Set<string>();
  const copy = boardContentFromSource({ items: [item], types: def.objectTypes, columns: [], placements: [], limits: [], archivedColumnIds: none, archivedCardIds: none, intakeId: null, labels: [], assignments: [], templates: [], listsOf: new Map(), typeKeys: ['facture'], withCards: true });
  if (!copy.ok) throw new Error(copy.message);
  const card = copy.content.cards[0]!;
  expect((await app.call('items.create', { projectId, typeKey: 'facture', title: card.title, fields: card.fields })).fields).toEqual(item.fields);
});

it('sans facture d’origine : aucune relation, aucune alerte « sans commande »', async () => {
  const made = await addCreditNote(call, projectId, cfg(), null, { title: 'Avoir reçu', amount: 80.5, fields: { numero_facture: 'AV-7' } });
  expect(made.fields).toEqual({ montant: -80.5, net_a_payer: -80.5, numero_facture: 'AV-7', [CREDIT_FIELD]: true });
  expect(await app.call('links.list', { projectId })).toEqual([]);
  expect((await summary()).alerts).toEqual([]);
  for (const amount of [0, -5, NaN]) await expect(addCreditNote(call, projectId, cfg(), null, { title: 'x', amount })).rejects.toMatchObject({ code: 'VALIDATION' });
});

it('TVA gérée : l’avoir s’écrit comme sa facture, à son taux ou avec la même part de TVA exacte', async () => {
  const p = (await app.call('projects.get', { id: projectId })).project;
  await app.call('projects.update', { id: projectId, rev: p.rev, fields: { [PROJECT_VAT.tracked]: 'ht', [PROJECT_VAT.entered]: 'ht', [PROJECT_VAT.rate]: 20 } });
  const several = await make('facture', { montant: 1200, [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.amount]: 150 });
  const a = await addCreditNote(call, projectId, cfg(), several, { title: 'Avoir', amount: 400 }, await vat());
  expect(a.fields).toMatchObject({ montant: -400, [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.amount]: -50 });
  const s = await summary();
  expect(s.pieces.find((x) => x.id === a.id)).toMatchObject({ amount: -350 });
  expect(s.invoices.find((x) => x.id === a.id)!.pay).toMatchObject({ toPay: -400, left: -400 });
  // Un autre taux, une autre base, une TVA lue sur le document : ce que dit l'appelant passe avant.
  expect(creditNoteFields(cfg(), several, { title: 'x', amount: 100, basis: 'ht', rate: 5.5 }, await vat())).toMatchObject({ montant: -100, [ITEM_VAT.entered]: 'ht', [ITEM_VAT.rate]: 5.5 });
  expect(creditNoteFields(cfg(), several, { title: 'x', amount: 100, basis: 'ht' }, await vat())).toMatchObject({ [ITEM_VAT.rate]: 14.29 });
  expect(creditNoteFields(cfg(), null, { title: 'x', amount: 120, basis: 'ttc', tax: 20 }, await vat())).toEqual({ montant: -120, [CREDIT_FIELD]: true, [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.amount]: -20 });
  // Une facture qui suit le réglage du projet : son avoir le suit aussi.
  expect(creditNoteFields(cfg(), await make('facture', { montant: 100 }), { title: 'x', amount: 10 }, await vat())).toEqual({ montant: -10, [CREDIT_FIELD]: true });
});

it('un avoir ne se paie pas en plusieurs fois, et n’est jamais « en retard de paiement »', async () => {
  const made = await addCreditNote(call, projectId, cfg(), null, { title: 'Avoir', amount: 100, fields: { date_echeance: '2020-01-01' } });
  await approve(made.id);
  await expect(payPart(call, cfg(), await get(made.id), -100, { date: '2026-01-01', amount: 50 })).rejects.toMatchObject({ code: 'VALIDATION' });
  const s = await summary();
  expect(s.invoices[0]).toMatchObject({ lateDays: 0 });
  expect(s.alerts).toEqual([]);
});

it('la fiche d’un avoir porte son nom et borne son montant à l’envers ; les autres fiches ne changent pas', async () => {
  const type = findType(def, 'facture')!;
  expect(typeForItem(def, type, { montant: 5 })).toBe(type);
  const own = typeForItem(def, type, { montant: -5, [CREDIT_FIELD]: true });
  expect(own.label).toBe('Avoir');
  expect(own.fields.map((f) => f.key)).toEqual(type.fields.map((f) => f.key));
  expect(own.fields.find((f) => f.key === 'montant')).toMatchObject({ max: 0 });
  expect(own.fields.find((f) => f.key === 'montant')!.min).toBeUndefined();
  expect(own.fields.find((f) => f.key === 'penalites')!.min).toBe(0);
});

it('un changement de version de la méthode, puis le retour, gardent l’avoir', async () => {
  const made = await addCreditNote(call, projectId, cfg(), null, { title: 'Avoir', amount: 100 });
  const move = async (toVersion: string) => {
    const plan = await app.call('projects.migrationPlan', { id: projectId, toVersion });
    expect(plan.dataLoss).toEqual([]);
    const { rev } = (await app.call('projects.get', { id: projectId })).project;
    return app.call('projects.migrate', { id: projectId, rev, toVersion, stateMappings: {}, acceptDataLoss: false });
  };
  const { migration } = await move('1.17.0');
  expect((await get(made.id)).fields).toEqual(made.fields);
  const { rev } = (await app.call('projects.get', { id: projectId })).project;
  await app.call('projects.revertMigration', { id: projectId, rev, migrationId: migration.id });
  expect((await get(made.id)).fields).toEqual(made.fields);
});
