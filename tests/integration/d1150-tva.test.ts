/** D-1150 à D-1153 — TVA d'un projet réel (« par phases ») : réglage enregistré, pièces, paiement en plusieurs fois, accord, portefeuille, historique. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { gapsOf } from '../../src/backend/modules/providers/claims';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { payInvoice, payPart, PAYMENTS_FIELD, removePart, type GestureCall } from '../../src/core/procurement';
import { ITEM_VAT, PROJECT_VAT, vatOf } from '../../src/core/vat';
import { passerCommande } from '../helpers/achats';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let def: MethodDefinition;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'TVA' });
  projectId = (await app.call('projects.create', { name: 'Écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0' })).id;
  def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.16.0' })).definition;
});
afterEach(() => env.cleanup());

const call = ((m: string, q: unknown) => app.call(m as never, q as never)) as unknown as GestureCall;
const get = (id: string): Promise<Item> => app.call('items.get', { id });
const make = (typeKey: string, fields: FieldValues): Promise<Item> => app.call('items.create', { projectId, typeKey, title: typeKey, fields });
const project = async () => (await app.call('projects.get', { id: projectId })).project;
const set = async (fields: FieldValues) => {
  const p = await project();
  return app.call('projects.update', { id: projectId, rev: p.rev, fields });
};
const manage = (tracked: string, entered: string, rate = 20) => set({ [PROJECT_VAT.tracked]: tracked, [PROJECT_VAT.entered]: entered, [PROJECT_VAT.rate]: rate });
const vat = async () => vatOf((await project()).fields);
const cfg = () => (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.typeKey === 'facture')!;
const summary = () => app.call('procurement.summary', { projectId });
const budget = () => app.call('finance.budget', { projectId });

it('le réglage s’enregistre, se refuse s’il est faux, et s’enlève ; les fiches ne changent jamais', async () => {
  const line = await make('ligne_budgetaire', { montant_prevu: 1200, montant_engage: 600 });
  await expect(manage('brut', 'ht')).rejects.toMatchObject({ code: 'VALIDATION' });
  await expect(manage('ht', 'ht', 120)).rejects.toMatchObject({ code: 'VALIDATION' });
  const before = await budget();
  await manage('ht', 'ht');
  expect((await budget()).totals).toEqual(before.totals);
  await manage('ht', 'ttc');
  expect(await budget()).toMatchObject({ currency: '€ HT', totals: { planned: 1000, committed: 500 } });
  expect(await get(line.id)).toEqual(line);
  await set({ [PROJECT_VAT.tracked]: null, [PROJECT_VAT.entered]: null, [PROJECT_VAT.rate]: null });
  expect(await budget()).toEqual(before);
  // Le portefeuille compte comme le projet.
  await manage('ttc', 'ht', 10);
  const row = (await app.call('portfolio.overview', { today: '2026-06-01' })).rows.find((r) => r.projectId === projectId)!;
  expect(row.budget).toMatchObject({ applicable: true, value: { currency: '€ TTC', planned: 1320, committed: 660 } });
  const events = await app.call('history.list', { projectId, limit: 50 });
  expect(events.some((e) => e.changes.some((c) => c.field === `fields.${PROJECT_VAT.tracked}`))).toBe(true);
});

it('la TVA d’une fiche : seulement sur un montant, la TVA exacte seulement sur une pièce', async () => {
  await manage('ttc', 'ht');
  const line = await make('ligne_budgetaire', { montant_prevu: 1000, [ITEM_VAT.rate]: 5.5 });
  expect((await budget()).totals.planned).toBe(1055);
  await expect(app.call('items.update', { id: line.id, rev: line.rev, fields: { [ITEM_VAT.amount]: 3 } })).rejects.toMatchObject({ code: 'VALIDATION' });
  await expect(app.call('items.update', { id: line.id, rev: line.rev, fields: { [ITEM_VAT.rate]: 300 } })).rejects.toMatchObject({ code: 'VALIDATION' });
  const action = await make('action', {});
  await expect(app.call('items.update', { id: action.id, rev: action.rev, fields: { [ITEM_VAT.rate]: 20 } })).rejects.toMatchObject({ code: 'VALIDATION' });
  await make('facture', { montant: 1000, ligne_budgetaire: line.id, [ITEM_VAT.amount]: 120 });
  expect((await summary()).pieces[0]).toMatchObject({ amount: 1120 });
});

it('une facture HT se paie en TTC, en plusieurs fois, et le budget HT retrouve son montant au centime', async () => {
  await manage('ht', 'ht');
  const line = await make('ligne_budgetaire', { montant_prevu: 5000 });
  let f = await make('facture', { montant: 1000.01, ligne_budgetaire: line.id });
  f = await app.call('items.transition', { id: f.id, rev: f.rev, to: 'bon_a_payer' });
  expect((await summary()).invoices[0]).toMatchObject({ toPay: 1000.01, pay: { toPay: 1200.01, left: 1200.01 } });
  await payPart(call, cfg(), f, 1200.01, { date: '2026-02-01', amount: 100.05 }, await vat());
  await payPart(call, cfg(), await get(f.id), 1099.96, { date: '2026-02-02', amount: 33.33 }, await vat());
  expect((await get(f.id)).fields[PAYMENTS_FIELD]).toContain('83.375 (100.05 TTC)');
  expect((await summary()).invoices[0]!.pay).toMatchObject({ partPaid: 133.38, left: 1066.63, installments: [{ amount: 100.05 }, { amount: 33.33 }] });
  await expect(payInvoice(call, def, cfg(), await get(f.id), 866.62, '2026-03-01', await vat())).rejects.toMatchObject({ code: 'CONFLICT' });
  await removePart(call, cfg(), await get(f.id), { date: '2026-02-02', amount: 33.33 }, await vat());
  await payInvoice(call, def, cfg(), await get(f.id), 1099.96, '2026-03-01', await vat());
  const s = await summary();
  expect(s.invoices[0]).toMatchObject({ paid: true });
  expect(s.alerts.filter((a) => a.kind === 'paid_over_due')).toEqual([]);
  expect((await budget()).totals.actual).toBe(1000.01);
});

it('l’accord porte sur le TTC : mettre la TVA en route ne le redemande pas, dire « TTC » d’un montant HT le redemande', async () => {
  const order = await make('commande', { montant: 1000 });
  await passerCommande((m, q) => app.call(m as never, q as never), order.id);
  await manage('ht', 'ht');
  expect((await summary()).orders[0]!.agreementChange).toBeNull();
  let now = await get(order.id);
  await app.call('items.update', { id: now.id, rev: now.rev, fields: { [ITEM_VAT.rate]: 10 } });
  expect((await summary()).orders[0]!.agreementChange).toMatchObject({ agreed: 1200, now: 1100 });
  now = await get(order.id);
  await app.call('procurement.confirmAmount', { itemId: now.id, rev: now.rev, amount: 1100 });
  expect((await summary()).orders[0]!.agreementChange).toBeNull();
});

it('une réponse de l’IA qui donne le même montant en TTC, ou sa TVA, n’est pas un écart ; un autre montant en est un', async () => {
  const line = await make('ligne_budgetaire', { montant_prevu: 1000 });
  const gaps = (text: string) => gapsOf(app.requireSession(), call as never, text, [{ ref: line.ref, verified: true, itemId: line.id }], '2026-06-01');
  expect((await gaps(`[${line.ref}] coûte 1 200 €.`)).size).toBe(1);
  await manage('ht', 'ht');
  expect((await gaps(`[${line.ref}] coûte 1 200 €.`)).size).toBe(0);
  expect((await gaps(`[${line.ref}] coûte 1 000 €.`)).size).toBe(0);
  expect((await gaps(`[${line.ref}] coûte 1 300 €.`)).size).toBe(1);
});
