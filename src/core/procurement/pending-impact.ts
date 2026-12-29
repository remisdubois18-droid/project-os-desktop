/** Ce qu'un changement de méthode retire du commandé (D-773) : dit avant l'accord, car le budget du projet baisse sans qu'aucun montant ne change. */
import { trackedCurrency, trackedItems, type Vat } from '../vat';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { withUnit } from '../domain/spacing';
import { plural } from '../domain/text';
import { formatMoney } from '../finance/format';
import { findState, findWorkflow } from '../domain/method-model';
import { num, orderPending } from './amounts';
import { procurementCurrency } from './compute';
import { resolveProcurementConfig } from './config';

/** Commandes comptées dans `from` et pas encore passées aux yeux de `to` ; `null` : aucune. */
export function ordersNoLongerCounted(from: MethodDefinition, to: MethodDefinition, items: readonly Item[], vat: Vat | null = null): string | null {
  const [before, after] = [resolveProcurementConfig(from).config, resolveProcurementConfig(to).config];
  if (!before || !after) return null;
  const gone = items.filter((i) => {
    if (i.deletedAt || findState(findWorkflow(from, i.typeKey), i.state)?.category === 'cancelled') return false;
    const [was, is] = [before, after].map((c) => c.pieces?.find((p) => p.typeKey === i.typeKey));
    return !!was && !!is && !orderPending(was, i.state) && orderPending(is, i.state);
  });
  if (gone.length === 0) return null;
  const total = trackedItems(from, gone, vat).reduce((sum, i) => sum + (num(i.fields, after.pieces!.find((p) => p.typeKey === i.typeKey)!.amountField) ?? 0), 0);
  return `${plural(gone.length, 'commande pas encore passée ne comptera plus', 'commandes pas encore passées ne compteront plus')} dans le commandé (${withUnit(formatMoney(total), trackedCurrency(procurementCurrency(to, after), vat))}). Passez-les pour les compter.`;
}
