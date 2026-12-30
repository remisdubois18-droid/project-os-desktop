/** D-1217, D-1222 — déplacer une facture garde ses paiements ; dupliquer un projet laisse les factures, sauf si la personne les coche. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { happenedTypes, leftByDefault } from '../../src/core/domain/happened-fields';
import { copyableTypes } from '../../src/core/domain/project-copy';
import { addCreditNote, CREDIT_FIELD, LAST_PAYMENT_FIELD, payInvoice, payPart, PAYMENTS_FIELD, type GestureCall } from '../../src/core/procurement';
import { ITEM_VAT, PROJECT_VAT, vatOf } from '../../src/core/vat';
import type { Atomic } from '../../src/renderer/api/atomic';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { readTemplateSource } from '../../src/renderer/features/projects/project-templates/project-template-run';
import { performTransfer, undoTransfer, type TransferRequest } from '../../src/renderer/features/projects/transfer/transfer-run';
import { runCardCopy } from '../../src/renderer/features/projects/views/card-copy-run';
import { templateFromProject } from '../../src/core/project-templates/from-project';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let copyCall: CopyCall;
let atomic: Atomic<CopyCall>;
let here: string;
let there: string;
let def: MethodDefinition;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Factures' });
  here = (await app.call('projects.create', { name: 'Ici', methodKey: 'builtin.phases', methodVersion: '1.16.0' })).id;
  there = (await app.call('projects.create', { name: 'Là-bas', methodKey: 'builtin.phases', methodVersion: '1.16.0' })).id;
  def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.16.0' })).definition;
  copyCall = app.call.bind(app) as unknown as CopyCall;
  atomic = await lotOf<CopyCall>(app);
});
afterEach(() => env.cleanup());

const call = ((m: string, q: unknown) => app.call(m as never, q as never)) as unknown as GestureCall;
const get = (id: string): Promise<Item> => app.call('items.get', { id });
const make = (typeKey: string, fields: FieldValues): Promise<Item> => app.call('items.create', { projectId: here, typeKey, title: typeKey, fields });
const cfg = () => (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.typeKey === 'facture')!;
const invoiceIn = async (projectId: string, id: string) => (await app.call('procurement.summary', { projectId })).invoices.find((f) => f.id === id);
const live = async (projectId: string) => (await app.call('items.list', { projectId })).filter((i) => !i.deletedAt);
const go = (itemIds: string[], mode: TransferRequest['mode'], to = 'facture') => performTransfer(copyCall, atomic, here, there, { mode, itemIds, types: { facture: to } });
const manageVat = async (tracked: 'ht' | 'ttc', entered: 'ht' | 'ttc') => {
  const { project } = await app.call('projects.get', { id: here });
  await app.call('projects.update', { id: here, rev: project.rev, fields: { [PROJECT_VAT.tracked]: tracked, [PROJECT_VAT.entered]: entered, [PROJECT_VAT.rate]: 20 } });
  return vatOf((await app.call('projects.get', { id: here })).project.fields);
};

it('une facture payée en partie se déplace avec ses paiements ; « Annuler » la remet', async () => {
  const invoice = await make('facture', { montant: 3600 });
  await payPart(call, cfg(), await get(invoice.id), 3600, { date: '2026-11-02', amount: 1200 });
  const done = await go([invoice.id], 'move');
  const moved = done.made[0]!;
  expect(moved.fields[PAYMENTS_FIELD]).toBe('2026-11-02 : 1200');
  expect(await invoiceIn(there, moved.id)).toMatchObject({ partPaid: 1200, left: 2400 });
  expect(done.plan.lost).toEqual([]);
  await undoTransfer(atomic, done);
  expect(await invoiceIn(here, invoice.id)).toMatchObject({ partPaid: 1200, left: 2400 });
});

it('avec la TVA : la somme payée en TTC reste la même dans un projet qui ne la gère pas', async () => {
  const vat = await manageVat('ht', 'ht');
  const invoice = await make('facture', { montant: 1000 });
  await payPart(call, cfg(), await get(invoice.id), 1200, { date: '2026-11-02', amount: 700 }, vat);
  const before = (await get(invoice.id)).fields[PAYMENTS_FIELD];
  const { made } = await go([invoice.id], 'move');
  expect(made[0]!.fields).toMatchObject({ [PAYMENTS_FIELD]: before, [ITEM_VAT.entered]: 'ht' });
  expect(before).toContain('(700 TTC)');
});

it('payée : sa date et son dernier paiement suivent', async () => {
  const invoice = await make('facture', { montant: 500 });
  await app.call('items.transition', { id: invoice.id, rev: (await get(invoice.id)).rev, to: 'bon_a_payer' });
  await payPart(call, cfg(), await get(invoice.id), 500, { date: '2026-11-02', amount: 200 });
  await payInvoice(call, def, cfg(), await get(invoice.id), 300, '2026-11-20');
  const source = await get(invoice.id);
  const { made } = await go([invoice.id], 'move');
  expect([made[0]!.fields[LAST_PAYMENT_FIELD], made[0]!.fields.date_paiement]).toEqual([source.fields[LAST_PAYMENT_FIELD], '2026-11-20']);
  expect(await invoiceIn(there, made[0]!.id)).toMatchObject({ paid: true, partPaid: 200 });
});

it('vers un type qui n’est pas une facture : ce qui n’a pas de place est dit par son nom', async () => {
  const invoice = await make('facture', { montant: 3600 });
  await payPart(call, cfg(), await get(invoice.id), 3600, { date: '2026-11-02', amount: 1200 });
  const { plan } = await go([invoice.id], 'move', 'commande');
  expect(plan.lost).toContain('Paiements partiels');
});

it('copier vers un autre projet : la facture repart à payer', async () => {
  const invoice = await make('facture', { montant: 3600 });
  await payPart(call, cfg(), await get(invoice.id), 3600, { date: '2026-11-02', amount: 1200 });
  const { made } = await go([invoice.id], 'copy');
  expect(made[0]!.fields[PAYMENTS_FIELD]).toBeUndefined();
  expect(await invoiceIn(there, made[0]!.id)).toMatchObject({ partPaid: 0, left: 3600 });
});

it('un avoir reste un avoir : déplacé, copié ailleurs, copié ici, jamais dans un modèle', async () => {
  const credit = await addCreditNote(call, here, cfg(), null, { title: 'Avoir', amount: 80 });
  const seen = (i: Item) => [i.fields.montant, i.fields[CREDIT_FIELD]];
  expect(seen((await go([credit.id], 'copy')).made[0]!)).toEqual([-80, true]);
  const type = def.objectTypes.find((t) => t.key === 'facture')!;
  const copied = await runCardCopy(copyCall, await get(credit.id), type, null);
  expect(copied.failures).toEqual([]);
  expect(seen(await get(copied.item!.id))).toEqual([-80, true]);

  await make('facture', { montant: 90 });
  const { read } = await readTemplateSource(copyCall, here);
  const made = templateFromProject({ ...read!, typeKeys: ['facture'], withSheet: false });
  expect(made.ok && [made.content.items.map((i) => i.fields.montant), made.lost.creditNotes]).toEqual([[90], 2]);

  expect(seen((await go([credit.id], 'move')).made[0]!)).toEqual([-80, true]);
});

it('dupliquer un projet : les factures sont décochées au départ, le reste suit ; cochées, elles viennent sans leurs paiements', async () => {
  const line = await make('ligne_budgetaire', { montant_prevu: 5000 });
  const order = await make('commande', { montant: 3600, ligne_budgetaire: line.id });
  const invoice = await make('facture', { montant: 3600, commande: order.id, ligne_budgetaire: line.id });
  await payPart(call, cfg(), await get(invoice.id), 3600, { date: '2026-11-02', amount: 1200 });
  await addCreditNote(call, here, cfg(), await get(invoice.id), { title: 'Avoir', amount: 80 });
  expect([...leftByDefault(def)]).toEqual(['facture']);
  const types = copyableTypes(def.objectTypes, happenedTypes(def)).map((t) => t.key);
  const copy = async (name: string, typeKeys: string[]) => {
    const { refusal, result } = await performProjectCopy(copyCall, { sourceId: here, name, typeKeys, dates: { mode: 'keep' } }, atomic);
    expect([refusal, result?.failure ?? null]).toEqual([null, null]);
    return live(result!.project!.id);
  };
  const usual = await copy('Sans factures', types.filter((k) => !leftByDefault(def).has(k)));
  expect(usual.map((i) => i.typeKey).sort()).toEqual(['commande', 'ligne_budgetaire']);
  const whole = await copy('Avec factures', types);
  const bills = whole.filter((i) => i.typeKey === 'facture');
  expect(bills.map((i) => [i.fields.montant, i.fields[CREDIT_FIELD] ?? false, i.fields[PAYMENTS_FIELD] ?? null])).toEqual([[3600, false, null], [-80, true, null]]);
});
