/** Gestes de l'argent à recevoir (D-796) : noter une somme reçue, demander ou facturer, préparer une facture. L'appelant passe l'appel d'un lot. */
import { PosError } from '../contracts/errors';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { roundAmount } from '../finance/format';
import { moveTo, values, type GestureCall } from '../procurement/gestures';
import { leftOf, type PaymentRow } from './compute';
import type { IncomeConfig } from './config';

const REFUSED = 'La méthode demande autre chose avant ce changement de statut. Ouvrez la fiche : elle le dit.';

/**
 * Somme arrivée, tout ou partie : elle s'ajoute à ce qui est déjà reçu. Le montant est atteint, ou `last` dit que rien d'autre ne viendra : la
 * ligne passe à son statut terminé.
 */
export async function receiveMoney(call: GestureCall, def: MethodDefinition, config: IncomeConfig, item: Pick<Item, 'id' | 'rev'>, row: Pick<PaymentRow, 'amount' | 'received'>, input: { amount: number; date: string; last: boolean }): Promise<{ item: Item; settled: boolean }> {
  if (!Number.isFinite(input.amount) || roundAmount(input.amount) === 0) throw new PosError('VALIDATION', 'Écrivez la somme reçue.');
  const pc = config.payments;
  const saved = await call('items.update', { id: item.id, rev: item.rev, fields: { [pc.receivedField]: roundAmount(row.received + input.amount), ...values([[pc.receivedOnField, input.date]]) } });
  const settled = input.last || (row.amount !== null && leftOf(row.amount, row.received + input.amount) === 0);
  const moved = await moveTo(call, def, saved, settled ? 'done' : 'active');
  if (settled && !moved) throw new PosError('VALIDATION', REFUSED);
  return { item: moved ?? saved, settled };
}

export interface AskInput {
  date: string;
  number: string;
  expected: string;
}
const askFields = (config: IncomeConfig, input: AskInput): FieldValues => values([[config.payments.askedField, input.date], [config.payments.numberField, input.number.trim()], [config.payments.expectedField, input.expected]]);

/** Versement demandé, ou facture envoyée, pour une somme déjà prévue. */
export async function askMoney(call: GestureCall, def: MethodDefinition, config: IncomeConfig, item: Pick<Item, 'id' | 'rev'>, input: AskInput): Promise<Item> {
  const saved = await call('items.update', { id: item.id, rev: item.rev, fields: askFields(config, input) });
  const moved = await moveTo(call, def, saved, 'active');
  if (!moved) throw new PosError('VALIDATION', REFUSED);
  return moved;
}

/** Facture au temps passé : le prix de la journée est figé dans le montant, un changement de prix ne touche pas les factures déjà faites. */
export async function invoiceDays(call: GestureCall, def: MethodDefinition, config: IncomeConfig, funding: Pick<Item, 'id' | 'projectId'>, input: AskInput & { title: string; days: number; dayPrice: number }): Promise<Item> {
  if (!(input.days > 0)) throw new PosError('VALIDATION', 'Écrivez le nombre de jours à facturer.');
  const pc = config.payments;
  const made = await call('items.create', {
    projectId: funding.projectId,
    typeKey: pc.typeKey,
    title: input.title,
    fields: { [pc.fundingField]: funding.id, ...values([[pc.daysField, input.days]]), [pc.amountField]: roundAmount(input.days * input.dayPrice), ...askFields(config, input) },
  });
  return (await moveTo(call, def, made, 'active')) ?? made;
}
