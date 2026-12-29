/** Tout ce qu'un écran peut montrer des montants d'un projet qui gère la TVA (D-1151) : en HT, en TTC, la TVA et les paiements. Sert au masquage. */
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { resolveFinanceConfig } from '../finance/config';
import { roundAmount } from '../finance/format';
import { invoicePay } from '../procurement/invoice-pay';
import { convert, type Vat, vatOf } from './convert';
import { convertedItem, moneyPlans, parentsIn } from './items';

export function shownAmounts(def: MethodDefinition, vat: Vat, items: readonly Item[], projectFields: FieldValues): { fields: ReadonlyMap<string, FieldValues[]>; amounts: number[] } {
  const parentOf = parentsIn(items);
  const amounts: number[] = [];
  const fields = new Map<string, FieldValues[]>();
  const say = (...list: (number | null | undefined)[]) => amounts.push(...list.flatMap((n) => (typeof n === 'number' && n !== 0 ? [roundAmount(n)] : [])));
  for (const item of items) {
    const plan = moneyPlans(def).get(item.typeKey);
    if (!plan) continue;
    const [net, gross] = [convertedItem(def, vat, item, 'ht', parentOf).fields, convertedItem(def, vat, item, 'ttc', parentOf).fields];
    fields.set(item.id, [net, gross]);
    for (const k of [...plan.amounts, ...plan.prices]) if (typeof net[k] === 'number' && typeof gross[k] === 'number') say(net[k], gross[k], gross[k] - net[k]);
    if (plan.invoice) {
      const pay = invoicePay(plan.invoice, item.fields, vatOf(projectFields));
      say(pay.toPay, pay.retention, pay.partPaid, pay.left, pay.lastPaid, ...pay.installments.map((p) => p.amount));
    }
  }
  const key = resolveFinanceConfig(def).config?.budget?.envelopeField;
  const envelope = key ? projectFields[key] : null;
  if (typeof envelope === 'number') for (const to of ['ht', 'ttc'] as const) say(convert(envelope, vat.entered, to, 1 + vat.rate / 100));
  return { fields, amounts };
}
