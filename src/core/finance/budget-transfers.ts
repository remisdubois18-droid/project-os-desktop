/**
 * Virements entre lignes du budget (D-571, UC-18). Un virement validé (état de catégorie `done`) baisse le prévu de la ligne d'origine et
 * monte celui de la ligne d'arrivée du même montant : le total ne change jamais. Un virement impossible à compter n'est compté d'aucun
 * côté et son motif est donné. Fonction pure.
 */
import type { BudgetConfig, BudgetLine, BudgetMeasure, BudgetTransfer, BudgetTransfers, BudgetTypeConfig, VatRoundings } from '../contracts/api/finance';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType, stateCategory } from '../domain/method-model';
import { resolveFinanceConfig } from './config';
import { exceeds, slackBetween, sumRoundings } from '../vat/convert';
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

/**
 * Règle unique du dépassement (ligne, groupe, total) : rien de commandé ni de payé ne dépasse rien, même un prévu rendu négatif par un
 * virement. `slack` : écart que l'arrondi de la TVA explique (D-1216).
 */
export const exceedsPlanned = (amount: number | null, planned: number | null, slack = 0): boolean => !!amount && planned !== null && exceeds(amount, planned, slack);

/** Montants d'une ligne au-delà de son prévu, partagés avec le portefeuille. */
export const lineOverruns = (l: { planned: number | null; committed: number | null; actual: number | null }, roundings?: VatRoundings): Exclude<BudgetMeasure, 'planned'>[] =>
  (['committed', 'actual'] as const).filter((m) => exceedsPlanned(l[m], l.planned, slackBetween(roundings, 'planned', m)));

/**
 * Écart que l'arrondi de la TVA explique entre deux totaux de ces lignes (D-1216) : les arrondis des deux mesures, sur les lignes où elles diffèrent.
 * Une ligne où elles sont égales au centime n'apporte rien à l'écart.
 */
export const totalsSlack = <K extends BudgetMeasure | 'forecast'>(lines: readonly (Partial<Record<K, number | null>> & Pick<BudgetLine, 'converted'>)[], a: K, b: K): number => {
  const r = sumRoundings(lines.filter((l) => (l[a] ?? 0) !== (l[b] ?? 0)).map((l) => l.converted));
  return slackBetween(r, a, b);
};

/** Alerte d'une ligne, au tableau et dans l'export. */
export const lineAlertText = (l: Pick<BudgetLine, 'planned' | 'overruns'>): string | null =>
  l.overruns.length > 0
    ? `Dépassement (${l.overruns.map((m) => (m === 'committed' ? 'commandé' : 'payé')).join(', ')})`
    : l.planned !== null && l.planned < 0
      ? 'Prévu négatif'
      : null;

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

/** Type d'élément qui porte les virements du budget, ou `null` : une écriture, ni du périmètre ni un travail qui finit. */
export const transferTypeKey = (def: MethodDefinition): string | null => resolveFinanceConfig(def).config?.budget?.transfers?.typeKey ?? null;
