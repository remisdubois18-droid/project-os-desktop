/**
 * Champ d'un montant, tel qu'il se remplit quand la TVA est gérée (D-1459) : l'unité est dite à côté du nom, « Montant (€ TTC) ». L'aide que portent
 * les méthodes déjà livrées dit alors le contraire de ce que fait l'application : elle se tait. La méthode, elle, n'est pas changée.
 */
import type { Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { resolveFinanceConfig } from '../finance/config';
import { bareCurrency, basisCurrency, type Vat } from './convert';
import { moneyPlans, parentsIn, vatOfItem } from './items';

const OLD_HELP = /\s*Saisissez le montant tel que votre organisation le suit \(HT ou TTC\) : le logiciel ne convertit rien\.\s*/;

export function amountFieldText(def: MethodDefinition, vat: Vat | null | undefined, item: Pick<Item, 'typeKey' | 'fields'>, items: readonly Pick<Item, 'id' | 'typeKey' | 'fields'>[], f: FieldDef): FieldDef {
  if (!vat || f.type !== 'number') return f;
  const plan = moneyPlans(def).get(item.typeKey);
  if (!plan || ![...plan.amounts, ...plan.prices].includes(f.key)) return f;
  const basis = vatOfItem(def, vat, item, parentsIn(items))?.entered ?? vat.entered;
  const unit = basisCurrency(plan.currency ?? resolveFinanceConfig(def).config?.budget?.currency ?? '€', basis);
  const description = f.description?.replace(OLD_HELP, ' ').trim();
  const out: FieldDef = { ...f, label: `${f.label.replace(/\s*\([^()]*\)$/, (own) => (own.trim() === `(${bareCurrency(unit)})` ? '' : own))} (${unit})` };
  if (description) out.description = description;
  else delete out.description;
  return out;
}
