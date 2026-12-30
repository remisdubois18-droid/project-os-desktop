/**
 * D-1218 et D-1219 : ce qui est payé dans « Marchés et achats » se retrouve dans le budget et dans la valeur acquise, au jour où il a été payé.
 * Méthode « par phases » fournie.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { addCreditNote, payInvoice, payPart, type GestureCall } from '../../src/core/procurement';
import { passerCommande } from '../helpers/achats';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let def: MethodDefinition;
let today: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Payé' });
  projectId = (await app.call('projects.create', { name: 'Écrans', methodKey: 'builtin.phases', methodVersion: '1.17.0' })).id;
  def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.17.0' })).definition;
  today = app.requireSession().today();
});
afterEach(() => env.cleanup());

const call = ((m: string, q: unknown) => app.call(m as never, q as never)) as unknown as GestureCall;
const get = (id: string): Promise<Item> => app.call('items.get', { id });
const make = (typeKey: string, fields: FieldValues): Promise<Item> => app.call('items.create', { projectId, typeKey, title: typeKey, fields });
const cfg = () => (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.typeKey === 'facture')!;
const budget = () => app.call('finance.budget', { projectId });
const earned = (asOf?: string) => app.call('finance.earnedValue', { projectId, ...(asOf ? { asOf } : {}) });
const ordered = async (line: Item, montant: number): Promise<Item> => {
  const order = await make('commande', { montant, ligne_budgetaire: line.id });
  await passerCommande(call as never, order.id);
  return order;
};
async function paid(fields: FieldValues, on: string): Promise<Item> {
  const made = await make('facture', fields);
  await app.call('items.transition', { id: made.id, rev: made.rev, to: 'bon_a_payer' });
  await payInvoice(call, def, cfg(), await get(made.id), made.fields.montant as number, on);
  return get(made.id);
}
/** Une personne payée et une tâche : sans charge ni taux, la valeur acquise n'a rien à montrer. */
async function withWork() {
  const who = (await app.call('people.add', { name: 'Zed' })).people.find((x) => x.name === 'Zed')!;
  await app.call('resources.setRate', { personId: who.id, amount: 0.01, currency: '€', unit: 'j' });
}

describe('D-1218 — la valeur acquise compte chaque paiement à sa date', () => {
  it('les trois cas de l’audit : tout ce qui est payé est au coût réel, comme au budget', async () => {
    await withWork();
    const past = await make('ligne_budgetaire', { montant_prevu: 10000, date_prevue: addDays(today, -40) });
    const undated = await make('ligne_budgetaire', { montant_prevu: 5000, date_prevue: addDays(today, -10) });
    const later = await make('ligne_budgetaire', { montant_prevu: 8000, date_prevue: addDays(today, 60) });
    for (const [line, montant] of [[past, 10000], [undated, 5000], [later, 8000]] as const) {
      const order = await ordered(line, montant);
      await paid({ montant, commande: order.id, ligne_budgetaire: line.id }, addDays(today, -1));
    }
    expect((await budget()).totals.actual).toBe(23000);
    const now = await earned();
    expect(now).toMatchObject({ actualCost: 23000, budgetAtCompletion: 23000, plannedValue: 15000 });
    // Deux jours plus tôt, rien n'était payé.
    expect(await earned(addDays(today, -2))).toMatchObject({ actualCost: 0, plannedValue: 15000 });
  }, 60_000);

  it('un paiement en deux fois compte à ses deux dates', async () => {
    await withWork();
    const line = await make('ligne_budgetaire', { montant_prevu: 900, date_prevue: addDays(today, -30) });
    const order = await ordered(line, 900);
    const invoice = await make('facture', { montant: 900, commande: order.id, ligne_budgetaire: line.id });
    await app.call('items.transition', { id: invoice.id, rev: invoice.rev, to: 'bon_a_payer' });
    await payPart(call, cfg(), await get(invoice.id), 900, { amount: 400, date: addDays(today, -20) });
    expect((await earned()).actualCost).toBe(400);
    await payInvoice(call, def, cfg(), await get(invoice.id), 500, addDays(today, -5));
    expect((await earned(addDays(today, -10))).actualCost).toBe(400);
    expect((await earned()).actualCost).toBe(900);
  }, 60_000);

  it('un payé saisi sur une ligne datée plus tard n’est pas compté, et c’est dit', async () => {
    await withWork();
    await make('ligne_budgetaire', { montant_prevu: 300, montant_realise: 300, date_prevue: addDays(today, 30) });
    const s = await earned();
    expect(s.actualCost).toBe(0);
    expect(s.explanations.find((e) => e.key === 'actualCost')!.text).toMatch(/ni 300,00 de payé daté après cette date/);
  }, 60_000);
});

describe('D-1219 — une facture payée ne manque plus au budget en silence', () => {
  it('sans ligne à elle, elle compte sur celle de sa commande', async () => {
    const line = await make('ligne_budgetaire', { montant_prevu: 100 });
    const order = await ordered(line, 60);
    await paid({ montant: 60, commande: order.id }, addDays(today, -1));
    const b = await budget();
    expect(b.lines[0]).toMatchObject({ committed: 60, actual: 60 });
    expect(b.lines[0]!.linked!.explanation).toContain('1 facture rattachée par sa commande');
    expect(b.alerts).toEqual([]);
  }, 60_000);

  it('sa propre ligne passe avant celle de sa commande', async () => {
    const [mine, other] = [await make('ligne_budgetaire', { montant_prevu: 100 }), await make('ligne_budgetaire', { montant_prevu: 100 })];
    const order = await ordered(other, 60);
    await paid({ montant: 60, commande: order.id, ligne_budgetaire: mine.id }, addDays(today, -1));
    const b = await budget();
    expect(b.lines.map((l) => l.actual ?? 0)).toEqual([60, 0]);
  }, 60_000);

  it('sans ligne ni commande, le budget la signale et la donne ; payée en partie, seulement ce qui est payé', async () => {
    await make('ligne_budgetaire', { montant_prevu: 100 });
    const a = await paid({ montant: 300 }, addDays(today, -1));
    const part = await make('facture', { montant: 100 });
    await app.call('items.transition', { id: part.id, rev: part.rev, to: 'bon_a_payer' });
    expect((await budget()).alerts).toMatchObject([{ kind: 'unattached', itemIds: [a.id] }]);
    await payPart(call, cfg(), await get(part.id), 100, { amount: 60, date: addDays(today, -1) });
    const alert = (await budget()).alerts[0]!;
    expect(alert.message.replace(/\s/g, ' ')).toBe('2 factures payées ne sont rattachées à aucune ligne du budget : 360,00 € ne comptent pas dans le payé.');
    expect(alert.itemIds).toEqual([a.id, part.id]);
    // Un avoir réglé se nomme à part, et vient en moins.
    const credit = await addCreditNote(call, projectId, cfg(), null, { title: 'Avoir', amount: 10 });
    await app.call('items.transition', { id: credit.id, rev: credit.rev, to: 'bon_a_payer' });
    await payInvoice(call, def, cfg(), await get(credit.id), -10, addDays(today, -1));
    expect((await budget()).alerts[0]!.message.replace(/\s/g, ' ')).toBe('2 factures payées et 1 avoir réglé ne sont rattachés à aucune ligne du budget : 350,00 € ne comptent pas dans le payé.');
  }, 60_000);

  it('un projet sans ligne de budget n’est pas dérangé', async () => {
    await paid({ montant: 300 }, addDays(today, -1));
    expect((await budget()).alerts).toEqual([]);
  }, 60_000);
});
