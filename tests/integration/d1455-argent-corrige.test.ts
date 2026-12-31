/** D-1455 à D-1463 dans la partie locale : gestes, avertissements avant un changement de statut, budget, tableau de bord. Méthode « par phases » fournie. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { toolFieldDef } from '../../src/core/domain/tool-fields';
import { acceptedNumber, LAST_PAYMENT_FIELD, payInvoice, payPart, PAYMENTS_FIELD, removeLast, removePart, SAME_NUMBER_FIELD, type GestureCall } from '../../src/core/procurement';
import { vatOf } from '../../src/core/vat';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let def: MethodDefinition;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Achats' });
  projectId = (await app.call('projects.create', { name: 'Écrans', methodKey: 'builtin.phases', methodVersion: '1.17.0' })).id;
  def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.17.0' })).definition;
});
afterEach(() => env.cleanup());

const call = ((m: string, q: unknown) => app.call(m as never, q as never)) as unknown as GestureCall;
const flat = (s: string | undefined) => s?.replace(/[\u00a0\u202f]/g, ' ');
const get = (id: string): Promise<Item> => app.call('items.get', { id });
const make = (typeKey: string, fields: FieldValues, title = typeKey): Promise<Item> => app.call('items.create', { projectId, typeKey, title, fields });
const move = async (id: string, to: string, comment?: string): Promise<Item> => app.call('items.transition', { id, rev: (await get(id)).rev, to, ...(comment ? { comment } : {}) });
const edit = async (id: string, fields: FieldValues): Promise<Item> => app.call('items.update', { id, rev: (await get(id)).rev, fields });
const cfg = () => (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.typeKey === 'facture')!;
const summary = () => app.call('procurement.summary', { projectId });
const budget = () => app.call('finance.budget', { projectId });
const approved = async (fields: FieldValues): Promise<Item> => move((await make('facture', fields)).id, 'bon_a_payer');
const warningOf = async (id: string, to: string) => flat((await app.call('items.availableTransitions', { id })).find((o) => o.to === to)?.warning);

it('payée, augmentée, puis payée pour le reste : chaque paiement garde sa date et sa somme', async () => {
  const line = await make('ligne_budgetaire', { montant_prevu: 20_000 });
  const f = await approved({ montant: 10_000, ligne_budgetaire: line.id });
  await payInvoice(call, def, cfg(), f, 10_000, '2026-11-02');
  await edit(f.id, { montant: 12_000 });
  expect((await summary()).invoices[0]).toMatchObject({ paid: false, left: 2000, partPaid: 10_000 });
  expect((await budget()).totals.actual).toBe(10_000);
  // Rien n'a été réécrit : le montant remis, la facture est de nouveau payée.
  await edit(f.id, { montant: 10_000 });
  expect((await summary()).invoices[0]).toMatchObject({ paid: true });
  await edit(f.id, { montant: 12_000 });
  // Une partie du reste, puis la fin.
  await payPart(call, cfg(), await get(f.id), 2000, { date: '2026-12-01', amount: 500 });
  let s = await summary();
  expect(s.pieces[0]!.installments).toEqual([{ date: '2026-11-02', amount: 10_000 }, { date: '2026-12-01', amount: 500 }]);
  // Le paiement d'avant est recopié parmi les paiements partiels, sans compter deux fois.
  expect((await get(f.id)).fields[PAYMENTS_FIELD]).toBe('2026-11-02 : 10000 (solde)\n2026-12-01 : 500');
  expect((await budget()).totals.actual).toBe(10_500);
  expect(s.invoices[0]).toMatchObject({ left: 1500, paid: false });
  // Le paiement d'avant ne se retire pas comme un paiement partiel : il s'annule par le statut.
  await expect(removePart(call, cfg(), await get(f.id), { date: '2026-11-02', amount: 10_000 })).rejects.toMatchObject({ code: 'CONFLICT' });
  await payInvoice(call, def, cfg(), await get(f.id), 1500, '2026-12-15');
  s = await summary();
  expect(s.invoices[0]).toMatchObject({ paid: true });
  expect((await get(f.id)).fields).toMatchObject({ date_paiement: '2026-12-15', [PAYMENTS_FIELD]: '2026-11-02 : 10000\n2026-12-01 : 500', [LAST_PAYMENT_FIELD]: '2026-12-15 : 1500 (solde 2)' });
  expect((await budget()).totals.actual).toBe(12_000);
  expect(s.alerts.filter((a) => a.kind.startsWith('paid'))).toEqual([]);
});

it('avec la TVA : la somme payée en TTC reste écrite telle quelle', async () => {
  const project = await app.call('projects.get', { id: projectId });
  await app.call('projects.update', { id: projectId, rev: project.project.rev, fields: { outil_tva_suivi: 'ttc', outil_tva_saisie: 'ht', outil_tva_taux: 20 } });
  const vat = vatOf((await app.call('projects.get', { id: projectId })).project.fields)!;
  const f = await approved({ montant: 1000 });
  await payInvoice(call, def, cfg(), f, 1200, '2026-11-02', vat);
  await edit(f.id, { montant: 1100 });
  expect((await summary()).invoices[0]!.pay).toMatchObject({ toPay: 1320, partPaid: 1200, left: 120 });
  await payInvoice(call, def, cfg(), await get(f.id), 120, '2026-12-15', vat);
  expect((await get(f.id)).fields).toMatchObject({ [PAYMENTS_FIELD]: '2026-11-02 : 1000 (1200 TTC)', [LAST_PAYMENT_FIELD]: '2026-12-15 : 100 (120 TTC) (solde 2)' });
  expect((await summary()).invoices[0]).toMatchObject({ paid: true });
});

it('avant d’annuler une ligne ou une facture déjà payée, la fenêtre le dit ; après, le budget aussi', async () => {
  const line = await make('ligne_budgetaire', { montant_prevu: 2000 });
  const other = await make('ligne_budgetaire', { montant_prevu: 100 });
  const f = await approved({ montant: 1200, ligne_budgetaire: line.id });
  await payPart(call, cfg(), f, 1200, { date: '2026-11-02', amount: 300 });
  const gone = (await app.call('items.availableTransitions', { id: line.id })).map((o) => o.to).find((to) => to.startsWith('annul'))!;
  expect(await warningOf(line.id, gone)).toBe('300,00 € sont déjà payés sur cette ligne. Annulée, elle ne comptera plus dans le budget.');
  expect(await warningOf(other.id, gone)).toBeUndefined();
  expect(await warningOf(f.id, 'annulee')).toBe('300,00 € sont déjà payés sur cette facture. Annulée, elle ne comptera plus dans le payé.');
  const all = await app.call('items.listTransitions', { ids: [line.id, other.id, f.id] });
  expect(all.map((x) => x.options.filter((o) => o.warning).map((o) => o.to))).toEqual([[gone], [], ['annulee']]);

  await move(f.id, 'annulee', 'Erreur du fournisseur');
  expect((await budget()).alerts.map((a) => a.kind)).toEqual(['paid_cancelled']);
  // L'argent est revenu : le paiement se retire, plus rien à dire.
  await removePart(call, cfg(), await get(f.id), { date: '2026-11-02', amount: 300 });
  expect((await budget()).alerts).toEqual([]);
  expect((await summary()).alerts.filter((a) => a.kind === 'paid_cancelled')).toEqual([]);
});

it('la valeur acquise dit ce qu’elle laisse de côté', async () => {
  const who = (await app.call('people.add', { name: 'Zed' })).people.find((x) => x.name === 'Zed')!;
  await app.call('resources.setRate', { personId: who.id, amount: 0.01, currency: '€', unit: 'j' });
  const line = await make('ligne_budgetaire', { montant_prevu: 2000, date_prevue: '2026-10-01' });
  const inside = await approved({ montant: 50, ligne_budgetaire: line.id });
  await payInvoice(call, def, cfg(), inside, 50, '2026-11-02');
  const notes = async () => (await app.call('finance.earnedValue', { projectId })).explanations.filter((e) => e.key === 'note.unattached').map((e) => flat(e.text));
  expect(await notes()).toEqual([]);
  const f = await approved({ montant: 900 });
  await payInvoice(call, def, cfg(), f, 900, '2026-11-02');
  expect(await notes()).toEqual(['1 facture payée n’est rattachée à aucune ligne du budget : 900,00 € ne comptent pas dans le payé, ni dans ces chiffres.']);
});

it('doublon écarté : la donnée s’écrit sur la facture, se nomme dans l’historique et ne va pas ailleurs', async () => {
  const lumen = await make('fournisseur', {}, 'Lumen');
  const [a, b] = [await approved({ montant: 10, numero_facture: 'F-77', fournisseur: lumen.id }), await approved({ montant: 10, numero_facture: 'F-77', fournisseur: lumen.id })];
  const twins = async () => (await summary()).alerts.filter((x) => x.kind === 'same_number').map((x) => x.itemId);
  expect(await twins()).toEqual([b.id]);
  expect(await warningOf(a.id, 'close')).toContain(`Même numéro que ${b.ref}`);
  await edit(b.id, acceptedNumber(def, await get(b.id)));
  expect((await get(b.id)).fields[SAME_NUMBER_FIELD]).toBe('F-77');
  expect(await twins()).toEqual([]);
  expect(await warningOf(a.id, 'close')).toBeUndefined();
  expect(toolFieldDef(SAME_NUMBER_FIELD)?.label).toBe('Numéro déjà utilisé, vérifié');
  await expect(edit(lumen.id, { [SAME_NUMBER_FIELD]: 'F-77' })).rejects.toMatchObject({ code: 'VALIDATION' });
});

it('« Annuler le paiement » retire aussi sa somme : repayée le même jour pour un autre montant, elle est payée', async () => {
  const f = await approved({ montant: 1000 });
  await payInvoice(call, def, cfg(), f, 1000, '2026-11-02');
  await move(f.id, 'bon_a_payer', 'Erreur de montant');
  expect((await get(f.id)).fields[LAST_PAYMENT_FIELD]).toBeUndefined();
  await edit(f.id, { montant: 1200 });
  await app.call('items.transition', { id: f.id, rev: (await get(f.id)).rev, to: 'close', fields: { date_paiement: '2026-11-02' } });
  expect((await summary()).invoices[0]).toMatchObject({ paid: true });
  expect((await summary()).alerts.filter((a) => a.kind === 'paid_short')).toEqual([]);
});

it('une date de paiement corrigée garde sa somme ; une facture augmentée reste à payer pour le reste', async () => {
  const f = await approved({ montant: 1000 });
  await payInvoice(call, def, cfg(), f, 1000, '2026-11-02');
  await edit(f.id, { montant: 1200 });
  await edit(f.id, { date_paiement: '2026-11-03' });
  expect((await get(f.id)).fields[LAST_PAYMENT_FIELD]).toBe('2026-11-03 : 1000');
  expect((await summary()).invoices[0]).toMatchObject({ paid: false, left: 200 });
  // Annulée après une partie du reste : seul le paiement annulé s'en va.
  await payPart(call, cfg(), await get(f.id), 200, { date: '2026-12-01', amount: 50 });
  await move(f.id, 'bon_a_payer', 'Paiement refusé');
  expect((await get(f.id)).fields).toMatchObject({ [PAYMENTS_FIELD]: '2026-12-01 : 50' });
  expect((await summary()).invoices[0]).toMatchObject({ left: 1150 });
});

it('payée puis baissée puis annulée : le budget et les achats disent la somme versée, et elle se retire', async () => {
  await make('ligne_budgetaire', { montant_prevu: 2000 });
  const f = await approved({ montant: 1000 });
  await payInvoice(call, def, cfg(), f, 1000, '2026-11-02');
  await edit(f.id, { montant: 800 });
  await move(f.id, 'bon_a_payer', 'À reprendre').then(() => edit(f.id, { date_paiement: '2026-11-02', [LAST_PAYMENT_FIELD]: '2026-11-02 : 1000' }));
  await move(f.id, 'annulee', 'Refaite');
  expect(flat((await budget()).alerts[0]!.message)).toContain('1 000,00 €');
  expect(flat((await summary()).alerts.find((a) => a.kind === 'paid_cancelled')!.message)).toContain('1 000,00 €');
  await removeLast(call, cfg(), await get(f.id));
  expect((await summary()).alerts.filter((a) => a.kind === 'paid_cancelled')).toEqual([]);
});

it('une date de paiement vidée puis « Annuler » : la somme versée revient avec elle', async () => {
  const f = await approved({ montant: 10_000 });
  await payInvoice(call, def, cfg(), f, 10_000, '2026-11-02');
  await edit(f.id, { montant: 12_000 });
  const undo = async (fields: FieldValues) => app.call('items.update', { id: f.id, rev: (await get(f.id)).rev, fields, undo: true });
  await edit(f.id, { date_paiement: null });
  expect((await summary()).invoices[0]).toMatchObject({ paid: false, left: 12_000 });
  await undo({ date_paiement: '2026-11-02' });
  expect((await summary()).invoices[0]).toMatchObject({ paid: false, left: 2000, partPaid: 10_000 });
  // Le reste payé, puis sa date vidée : le premier paiement compte toujours. Une autre date ne reprend pas l'ancienne somme.
  await payPart(call, cfg(), await get(f.id), 2000, { date: '2026-12-01', amount: 500 });
  await move(f.id, 'bon_a_payer', 'Accord redonné').then(() => undo({ date_paiement: '2026-11-02', [LAST_PAYMENT_FIELD]: '2026-11-02 : 10000' }));
  await payInvoice(call, def, cfg(), await get(f.id), 1500, '2026-12-05');
  expect((await get(f.id)).fields[LAST_PAYMENT_FIELD]).toBe('2026-12-05 : 1500 (solde 2)');
  await edit(f.id, { date_paiement: null });
  expect((await summary()).invoices[0]).toMatchObject({ paid: false, left: 1500, partPaid: 10_500 });
  await edit(f.id, { date_paiement: '2026-12-09' });
  expect((await get(f.id)).fields[LAST_PAYMENT_FIELD]).toBeUndefined();
  expect((await summary()).invoices[0]).toMatchObject({ paid: true });
});
