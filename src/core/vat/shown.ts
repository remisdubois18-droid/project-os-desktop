/** Tout ce qu'un écran peut montrer des montants d'un projet qui gère la TVA (D-1151) : en HT, en TTC, la TVA et les paiements. Sert au masquage. */
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { resolveFinanceConfig } from '../finance/config';
import { roundAmount } from '../finance/format';
import { invoicePay } from '../procurement/invoice-pay';
import { convert, type Vat } from './convert';
import { convertedItem, moneyPlans, parentsIn } from './items';

type ParentOf = ReturnType<typeof parentsIn>;

const amount = (list: readonly (number | null | undefined)[]): number[] => list.flatMap((n) => (typeof n === 'number' && n !== 0 ? [roundAmount(n)] : []));

/** Montants d'un élément : ses champs en HT puis en TTC, et tout ce qui se montre à partir d'eux. `null` : une sorte sans argent. */
export function shownOf(def: MethodDefinition, vat: Vat, item: Item, parentOf: ParentOf): { fields: FieldValues[]; amounts: number[] } | null {
  const plan = moneyPlans(def).get(item.typeKey);
  if (!plan) return null;
  const [net, gross] = [convertedItem(def, vat, item, 'ht', parentOf).fields, convertedItem(def, vat, item, 'ttc', parentOf).fields];
  const amounts = [...plan.amounts, ...plan.prices].flatMap((k) => (typeof net[k] === 'number' && typeof gross[k] === 'number' ? amount([net[k], gross[k], gross[k] - net[k]]) : []));
  if (plan.invoice) {
    const pay = invoicePay(plan.invoice, item.fields, vat);
    amounts.push(...amount([pay.toPay, pay.retention, pay.partPaid, pay.left, pay.lastPaid, ...pay.installments.map((p) => p.amount)]));
  }
  return { fields: [net, gross], amounts };
}

export function shownAmounts(def: MethodDefinition, vat: Vat, items: readonly Item[], projectFields: FieldValues): { fields: ReadonlyMap<string, FieldValues[]>; amounts: number[] } {
  const parentOf = parentsIn(items);
  const amounts: number[] = [];
  const fields = new Map<string, FieldValues[]>();
  for (const item of items) {
    const shown = shownOf(def, vat, item, parentOf);
    if (!shown) continue;
    fields.set(item.id, shown.fields);
    amounts.push(...shown.amounts);
  }
  const key = resolveFinanceConfig(def).config?.budget?.envelopeField;
  const envelope = key ? projectFields[key] : null;
  if (typeof envelope === 'number') for (const to of ['ht', 'ttc'] as const) amounts.push(...amount([convert(envelope, vat.entered, to, 1 + vat.rate / 100)]));
  return { fields, amounts };
}
