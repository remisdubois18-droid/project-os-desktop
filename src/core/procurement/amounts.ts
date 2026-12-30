/**
 * Montants d'une facture (D-775) : une seule règle pour l'écran, le marché et le budget. Compté = montant − acomptes déjà facturés à part −
 * pénalités ; la retenue de garantie est une part du compté, payée plus tard. Sans ces réglages, le compté est le montant saisi.
 */
import type { ProcurementPieceTypeConfig } from '../contracts/api/procurement';
import type { FieldValues } from '../contracts/entities';
import { roundAmount } from '../finance/format';

export function num(values: FieldValues, key: string | undefined): number | null {
  if (!key) return null;
  const v = values[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export interface InvoiceAmounts {
  /** `null` sans montant saisi. */
  net: number | null;
  deposit: number;
  penalty: number;
  /** Retenue de garantie, entre 0 et le compté. */
  retention: number;
  toPay: number | null;
}

export function invoiceAmounts(cfg: Pick<ProcurementPieceTypeConfig, 'amountField' | 'depositField' | 'penaltyField' | 'retentionField'>, values: FieldValues): InvoiceAmounts {
  const amount = num(values, cfg.amountField);
  const deposit = num(values, cfg.depositField) ?? 0;
  const penalty = num(values, cfg.penaltyField) ?? 0;
  if (amount === null) return { net: null, deposit, penalty, retention: 0, toPay: null };
  const net = roundAmount(amount - deposit - penalty);
  const retention = Math.min(Math.max(0, num(values, cfg.retentionField) ?? 0), Math.max(0, net));
  return { net, deposit, penalty, retention, toPay: roundAmount(net - retention) };
}

/** Montants écrits dont le compté d'une pièce est fait : convertis d'une base de TVA à l'autre, ils sont arrondis chacun de leur côté (D-1216). */
export const amountRoundings = (cfg: Pick<ProcurementPieceTypeConfig, 'kind' | 'amountField' | 'depositField' | 'penaltyField'>, values: FieldValues): number =>
  (cfg.kind === 'invoice' ? [cfg.amountField, cfg.depositField, cfg.penaltyField] : [cfg.amountField]).filter((k) => num(values, k)).length;

/** Commande pas encore passée (D-773) : son statut est de ceux que la méthode désigne. */
export function orderPending(cfg: Pick<ProcurementPieceTypeConfig, 'kind' | 'pendingStates'>, state: string | null): boolean {
  return cfg.kind === 'order' && state !== null && (cfg.pendingStates ?? []).includes(state);
}
