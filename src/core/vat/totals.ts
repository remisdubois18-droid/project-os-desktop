/**
 * Nombres d'une liste tels que ses totaux les comptent (D-1167) : un montant se lit dans la base suivie par son projet, comme dans le budget et les
 * achats. La case, elle, garde ce qui a été écrit.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { moneyUnit, shownField } from '../domain/amount-fields';
import type { TotalRead } from '../domain/list-totals';
import { findType } from '../domain/method-model';
import { DEFAULT_CURRENCY, unitOf } from '../domain/number-format';
import { trackedCurrency, trackedEnvelope, type Vat } from './convert';
import { convertedItem, moneyPlans, parentsIn } from './items';

type Read = Pick<Item, 'id' | 'typeKey' | 'fields'>;
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** `items` : tous les éléments du projet, car un avenant ou une ligne reprend la TVA de son marché ou de sa commande. */
export function totalReader(def: MethodDefinition, vat: Vat | null, items: readonly Read[]): (item: Read, key: string) => TotalRead | null {
  const parentOf = parentsIn(items);
  const seen = new Map<Read, Read>();
  const tracked = (item: Read): Read => {
    let out = seen.get(item);
    if (!out) seen.set(item, (out = convertedItem(def, vat!, item, vat!.tracked, parentOf)));
    return out;
  };
  return (item, key) => {
    const own = findType(def, item.typeKey)?.fields.find((f) => f.key === key);
    const written = item.fields[key];
    if (own?.type !== 'number' || !isNumber(written)) return null;
    const field = shownField(def, item.typeKey, own);
    const plan = moneyPlans(def).get(item.typeKey);
    const planned = plan !== undefined && (plan.amounts.includes(key) || plan.prices.includes(key));
    const money = moneyUnit(def, item.typeKey, key);
    if (!planned && money === null) return { field, value: written };
    const unit = unitOf(field) || (money ?? plan?.currency ?? DEFAULT_CURRENCY);
    // Un prix unitaire ou une pénalité n'a pas toujours sa présentation : son total dit quand même sa devise.
    if (!vat) return { field: unitOf(field) ? field : { ...field, format: 'amount', unit }, value: written };
    const value = planned ? tracked(item).fields[key] : trackedEnvelope(vat, written);
    if (!isNumber(value)) return null;
    return { field: { ...field, unit: trackedCurrency(unit, vat) }, value, converted: value !== written };
  };
}
