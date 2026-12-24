/**
 * Virements entre lignes du budget (D-571, UC-18). Un virement validé (état de catégorie `done`) baisse le prévu de la ligne d'origine et
 * monte celui de la ligne d'arrivée du même montant : le total ne change jamais. Un virement impossible à compter n'est compté d'aucun
 * côté et son motif est donné. Fonction pure.
 */
import type { BudgetConfig, BudgetTransfer, BudgetTransfers, BudgetTypeConfig } from '../contracts/api/finance';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType, stateCategory } from '../domain/method-model';
import { roundAmount } from './format';

const numberIn = (fields: FieldValues, key: string | undefined): number | null => {
  const v = key ? fields[key] : undefined;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/**
 * Prévu d'une ligne, règle unique de l'onglet Budget et du portefeuille : montant prévu saisi, sinon quantité × prix unitaire ; les
 * virements validés s'y ajoutent.
 */
export function plannedOf(cfg: BudgetTypeConfig, fields: FieldValues, transferred: number | undefined): { planned: number | null; initial: number | null; fromQuantity: boolean } {
  const entered = numberIn(fields, cfg.plannedField);
  const quantity = numberIn(fields, cfg.quantityField);
  const unitPrice = numberIn(fields, cfg.unitPriceField);
  const fromQuantity = !!cfg.plannedField && entered === null && quantity !== null && unitPrice !== null;
  const initial = fromQuantity ? roundAmount(quantity * unitPrice) : entered;
  return { planned: transferred === undefined ? initial : roundAmount((initial ?? 0) + transferred), initial, fromQuantity };
}

type TransferItem = Pick<Item, 'id' | 'ref' | 'title' | 'typeKey' | 'state' | 'fields' | 'deletedAt'> & { copy?: Item['copy'] };

export function computeTransfers(def: MethodDefinition, config: BudgetConfig, items: readonly TransferItem[]): { transfers: BudgetTransfers | null; net: Map<string, number> } {
  const net = new Map<string, number>();
  const cfg = config.transfers;
  const type = cfg ? findType(def, cfg.typeKey) : undefined;
  if (!cfg || !type) return { transfers: null, net };
  const plannedTypes = new Set(config.types.filter((t) => t.plannedField).map((t) => t.typeKey));
  const lines = new Map(items.filter((i) => plannedTypes.has(i.typeKey) && !i.deletedAt && !i.copy).map((i) => [i.id, i]));
  const rows = items
    .filter((i) => i.typeKey === cfg.typeKey && !i.deletedAt && !i.copy)
    .map((i): BudgetTransfer => {
      const lineOf = (key: string) => {
        const id = i.fields[key];
        const line = typeof id === 'string' ? lines.get(id) : undefined;
        return line ? { id: line.id, ref: line.ref, title: line.title } : null;
      };
      const raw = numberIn(i.fields, cfg.amountField);
      const amount = raw === null ? null : roundAmount(raw);
      const from = lineOf(cfg.fromField);
      const to = lineOf(cfg.toField);
      const cancelled = [from, to].find((l) => l && stateCategory(def, lines.get(l.id)!.typeKey, lines.get(l.id)!.state) === 'cancelled');
      const issue =
        !from || !to
          ? 'une des deux lignes est absente ou supprimée'
          : from.id === to.id
            ? 'les deux lignes sont la même'
            : cancelled
              ? `la ligne ${cancelled.ref} est annulée`
              : amount === null || amount <= 0
                ? 'le montant est vide ou nul'
                : null;
      const category = stateCategory(def, i.typeKey, i.state);
      const status = category === 'cancelled' ? 'refused' : category !== 'done' ? 'pending' : issue ? 'invalid' : 'counted';
      if (status === 'counted') {
        net.set(from!.id, roundAmount((net.get(from!.id) ?? 0) - amount!));
        net.set(to!.id, roundAmount((net.get(to!.id) ?? 0) + amount!));
      }
      return { id: i.id, ref: i.ref, title: i.title, state: i.state, status, amount, from, to, issue };
    })
    .sort((a, b) => b.ref.localeCompare(a.ref, 'fr', { numeric: true }));
  return { transfers: { typeKey: type.key, label: type.label, rows }, net };
}

/** Textes d'alerte communs à l'onglet Budget et au portefeuille. */
export const invalidTransferText = (t: BudgetTransfer): string => `${t.ref} « ${t.title} » : virement validé mais non compté, ${t.issue}.`;
export const negativePlannedText = (l: { ref: string; title: string }, initial: number | null, money: (n: number) => string): string =>
  `${l.ref} « ${l.title} » : les virements retirent plus que le montant prévu (${money(initial ?? 0)}).`;
