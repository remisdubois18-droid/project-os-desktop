/**
 * Ce qui se paie d'une facture (D-1153). Une facture se règle toujours toutes taxes comprises : quand la TVA est gérée, l'écran et les
 * gestes comptent en TTC, même si le projet suit ses montants en HT et si la facture est écrite en HT. La somme payée s'enregistre en TTC,
 * à côté de sa valeur dans la saisie de la facture : elle ne bouge plus si le taux change, et reste lisible si la TVA n'est plus gérée.
 *
 * Une facture augmentée après son dernier paiement n'est plus soldée (D-1455) : ce paiement se lit alors comme un paiement partiel, à sa date, et
 * la facture redevient à payer pour le reste. Rien n'est réécrit : si le montant revient, elle est de nouveau payée.
 */
import type { ProcurementConfig, ProcurementInstallment, ProcurementInvoicePay, ProcurementPieceTypeConfig } from '../contracts/api/procurement';
import type { FieldValues, Item } from '../contracts/entities';
import { roundAmount } from '../finance/format';
import { convert, convertedFields, exceeds, fineAmount, itemVat, piecePlan, VAT_SLACK, type Vat } from '../vat';
import { invoiceAmounts } from './amounts';
import { installmentsOf, installmentsText, installmentsTotal, LAST_PAYMENT_FIELD, lastPaymentOf, PAYMENTS_FIELD } from './payments';

const payFields = (cfg: ProcurementPieceTypeConfig, fields: FieldValues, vat: Vat | null): FieldValues => (vat ? convertedFields(piecePlan(cfg), fields, itemVat(vat, fields, cfg.amountField), 'ttc') : fields);

/** Paiements tels qu'ils sont écrits, dernier paiement à part. */
export function writtenPay(cfg: ProcurementPieceTypeConfig, written: FieldValues, vat: Vat | null): ProcurementInvoicePay {
  const fields = payFields(cfg, written, vat);
  const { toPay, deposit, penalty, retention } = invoiceAmounts(cfg, fields);
  const installments = installmentsOf(fields);
  const partPaid = installmentsTotal(installments);
  const paid = cfg.paymentDateField ? fields[cfg.paymentDateField] : null;
  const lastPaid = lastPaymentOf(fields, typeof paid === 'string' ? paid : null);
  return { toPay, deposit, penalty, retention, partPaid, left: toPay === null ? null : roundAmount(toPay - partPaid), lastPaid, installments };
}

/** Facture augmentée après son dernier paiement : ses champs, ce paiement rangé avec les paiements partiels et la date de paiement vide ; `null` : rien de tel. */
export function raisedFields(cfg: ProcurementPieceTypeConfig, written: FieldValues, vat: Vat | null): FieldValues | null {
  const key = cfg.paymentDateField;
  if (!key || typeof written[key] !== 'string' || !written[LAST_PAYMENT_FIELD]) return null;
  const { left, lastPaid } = writtenPay(cfg, written, vat);
  // Un centime : la TVA relue dans l'autre base. Un paiement est toujours de quelque chose, jamais d'un avoir.
  if (left === null || lastPaid === null || !exceeds(left, lastPaid, VAT_SLACK)) return null;
  const last = installmentsOf({ [PAYMENTS_FIELD]: written[LAST_PAYMENT_FIELD]! }).filter((p) => p.date === written[key]);
  return { ...written, [key]: null, [LAST_PAYMENT_FIELD]: null, [PAYMENTS_FIELD]: installmentsText([...installmentsOf(written), ...last]) };
}

/** Éléments d'un projet, les factures augmentées après paiement lues comme payées en partie. Les autres sont rendus tels quels. */
export function openedInvoices(config: ProcurementConfig, items: readonly Item[], vat: Vat | null): { items: Item[]; raised: ReadonlySet<string> } {
  const cfgOf = new Map((config.pieces ?? []).filter((c) => c.kind === 'invoice').map((c) => [c.typeKey, c]));
  const raised = new Set<string>();
  return {
    items: items.map((i) => {
      const cfg = cfgOf.get(i.typeKey);
      const fields = cfg ? raisedFields(cfg, i.fields, vat) : null;
      if (!fields) return i;
      raised.add(i.id);
      return { ...i, fields };
    }),
    raised,
  };
}

/** Ce qui se paie, une facture augmentée après paiement comprise. */
export const invoicePay = (cfg: ProcurementPieceTypeConfig, written: FieldValues, vat: Vat | null): ProcurementInvoicePay => writtenPay(cfg, raisedFields(cfg, written, vat) ?? written, vat);

/** Somme payée, telle qu'elle s'écrit sur la facture. */
export function writtenPayment(cfg: ProcurementPieceTypeConfig, written: FieldValues, vat: Vat | null, payment: ProcurementInstallment): ProcurementInstallment {
  if (!vat) return payment;
  const x = itemVat(vat, written, cfg.amountField);
  return { date: payment.date, amount: fineAmount(convert(payment.amount, 'ttc', x.entered, x.ratio)), gross: roundAmount(payment.amount) };
}
