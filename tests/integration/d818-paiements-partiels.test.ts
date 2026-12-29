/** D-818 — une facture payée en plusieurs fois : reste à payer, budget daté paiement par paiement, retrait d'une erreur ; méthode « par phases ». */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { toolFieldDef } from '../../src/core/domain/tool-fields';
import { installmentsOf, installmentsText, payInvoice, payPart, PAYMENTS_FIELD, procurementBudgetFeed, removePart, resolveProcurementConfig, type GestureCall } from '../../src/core/procurement';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let def: MethodDefinition;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Achats' });
  projectId = (await app.call('projects.create', { name: 'Écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0' })).id;
  def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.16.0' })).definition;
});
afterEach(() => env.cleanup());

const call = ((m: string, q: unknown) => app.call(m as never, q as never)) as unknown as GestureCall;
const get = (id: string): Promise<Item> => app.call('items.get', { id });
const summary = () => app.call('procurement.summary', { projectId });
const approved = async (fields: FieldValues): Promise<Item> => {
  const i = await app.call('items.create', { projectId, typeKey: 'facture', title: 'Écrans', fields });
  return app.call('items.transition', { id: i.id, rev: i.rev, to: 'bon_a_payer' });
};
const cfg = () => (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.typeKey === 'facture')!;
const feed = async () => procurementBudgetFeed(def, resolveProcurementConfig(def), await app.call('items.list', { projectId })).unattached.map((s) => [s.amount, s.paidDate]);

it('deux paiements partiels, puis le reste : la facture n’est payée qu’au dernier', async () => {
  const f = await approved({ montant: 1000, retenue_garantie: 100 });
  await payPart(call, cfg(), f, 900, { date: '2026-02-01', amount: 300 });
  await payPart(call, cfg(), await get(f.id), 600, { date: '2026-01-15', amount: 100.5 });
  let s = await summary();
  expect(s.invoices[0]).toMatchObject({ toPay: 900, partPaid: 400.5, left: 499.5, paid: false });
  expect(s.pieces[0]!.installments).toEqual([{ date: '2026-01-15', amount: 100.5 }, { date: '2026-02-01', amount: 300 }]);
  expect((await get(f.id)).state).toBe('bon_a_payer');
  expect(await feed()).toEqual([[100.5, '2026-01-15'], [300, '2026-02-01'], [499.5, null], [100, null]]);
  // Le reste, ou plus, n'est pas une partie : c'est « Payer » qui clôt la facture.
  await expect(payPart(call, cfg(), await get(f.id), 499.5, { date: '2026-03-01', amount: 499.5 })).rejects.toThrow(/partie/);
  await expect(payPart(call, cfg(), await get(f.id), 499.5, { date: '2026-03-01', amount: 0 })).rejects.toThrow(/somme/);
  // Ce que la personne a lu n'est plus ce qui reste.
  await expect(payInvoice(call, def, cfg(), await get(f.id), 900, '2026-03-01')).rejects.toMatchObject({ code: 'CONFLICT' });
  await payInvoice(call, def, cfg(), await get(f.id), 499.5, '2026-03-01');
  s = await summary();
  expect(s.invoices[0]).toMatchObject({ paid: true });
  expect((await feed())[2]).toEqual([499.5, '2026-03-01']);
  expect(s.pieces[0]!.lastPaid).toBe(499.5);
  expect(s.alerts.filter((a) => a.kind === 'paid_over_due')).toEqual([]);
});

it('un paiement écrit par erreur se retire ; un montant baissé sous le déjà payé est signalé', async () => {
  const f = await approved({ montant: 1000 });
  await payPart(call, cfg(), f, 1000, { date: '2026-02-01', amount: 300 });
  await payPart(call, cfg(), await get(f.id), 700, { date: '2026-02-02', amount: 200 });
  await removePart(call, cfg(), await get(f.id), { date: '2026-02-01', amount: 300 });
  // Déjà retiré : le geste refait n'en retire pas un autre.
  await expect(removePart(call, cfg(), await get(f.id), { date: '2026-02-01', amount: 300 })).rejects.toMatchObject({ code: 'CONFLICT' });
  expect(installmentsOf((await get(f.id)).fields)).toEqual([{ date: '2026-02-02', amount: 200 }]);
  const now = await get(f.id);
  await app.call('items.update', { id: now.id, rev: now.rev, fields: { montant: 150 } });
  expect((await summary()).alerts.map((a) => a.kind)).toEqual(expect.arrayContaining(['paid_over_due', 'agreement_changed']));
  // Le facturé et le payé restent ceux des sommes écrites.
  expect((await feed()).reduce((n, [a]) => n + (a as number), 0)).toBe(150);
  await removePart(call, cfg(), await get(f.id), { date: '2026-02-02', amount: 200 });
  expect((await get(f.id)).fields[PAYMENTS_FIELD] ?? null).toBeNull();
});

it('la donnée n’est acceptée que sur une facture, se relit et a un nom dans l’historique', async () => {
  const order = await app.call('items.create', { projectId, typeKey: 'commande', title: 'Écrans', fields: {} });
  await expect(app.call('items.update', { id: order.id, rev: order.rev, fields: { [PAYMENTS_FIELD]: '2026-01-01 : 5' } })).rejects.toMatchObject({ code: 'VALIDATION' });
  expect(toolFieldDef(PAYMENTS_FIELD)?.label).toBe('Paiements partiels');
  expect(installmentsText([])).toBeNull();
  expect(installmentsOf({ [PAYMENTS_FIELD]: 'n’importe quoi\n2026-13-01 : 5\n2026-01-02 : 5' })).toEqual([{ date: '2026-01-02', amount: 5 }]);
});
