/**
 * Montant d'une commande pris dans le total de ses articles (D-1410). Le total se compte dans la saisie de la commande, HT ou TTC : converti
 * après coup, il garderait l'arrondi de chaque article, quelques centimes sur une longue commande.
 */
import type { ProcurementConfig, ProcurementOrderLineRow } from '../contracts/api/procurement';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType } from '../domain/method-model';
import { roundAmount } from '../finance/format';
import { convertedItem, parentsIn, vatOfItem, type Vat } from '../vat';

/** Champ à écrire sur la commande ; `null` : un article sans prix ou sans quantité, ou un montant que la méthode calcule. */
export function orderAmountFields(def: MethodDefinition, config: ProcurementConfig, vat: Vat | null, items: readonly Item[], order: Item, lines: readonly Pick<ProcurementOrderLineRow, 'id' | 'typeKey' | 'quantity'>[]): FieldValues | null {
  const field = findType(def, order.typeKey)?.fields.find((f) => f.key === config.pieces?.find((p) => p.typeKey === order.typeKey)?.amountField);
  if (!field || field.formula || lines.length === 0) return null;
  const entered = vat && vatOfItem(def, vat, order)?.entered;
  const parentOf = parentsIn(items);
  let sum = 0;
  for (const line of lines) {
    const item = items.find((i) => i.id === line.id);
    const priceField = config.orderLines?.find((c) => c.typeKey === line.typeKey)?.unitPriceField;
    const price = item && priceField ? (vat && entered ? convertedItem(def, vat, item, entered, parentOf) : item).fields[priceField] : null;
    if (typeof price !== 'number' || line.quantity === null) return null;
    sum = roundAmount(sum + roundAmount(line.quantity * price));
  }
  return sum > 0 ? { [field.key]: sum } : null;
}
