/**
 * Ce qui se paie d'une facture (D-1153). Une facture se règle toujours toutes taxes comprises : quand la TVA est gérée, l'écran et les
 * gestes comptent en TTC, même si le projet suit ses montants en HT et si la facture est écrite en HT. La somme payée s'enregistre en TTC,
 * à côté de sa valeur dans la saisie de la facture : elle ne bouge plus si le taux change, et reste lisible si la TVA n'est plus gérée.
 */
import type { ProcurementInstallment, ProcurementInvoicePay, ProcurementPieceTypeConfig } from '../contracts/api/procurement';
import type { FieldValues } from '../contracts/entities';
import { roundAmount } from '../finance/format';
import { convert, convertedFields, fineAmount, itemVat, piecePlan, type Vat } from '../vat';
import { invoiceAmounts } from './amounts';
import { installmentsOf, installmentsTotal, lastPaymentOf } from './payments';

const payFields = (cfg: ProcurementPieceTypeConfig, fields: FieldValues, vat: Vat | null): FieldValues => (vat ? convertedFields(piecePlan(cfg), fields, itemVat(vat, fields, cfg.amountField), 'ttc') : fields);

export function invoicePay(cfg: ProcurementPieceTypeConfig, written: FieldValues, vat: Vat | null): ProcurementInvoicePay {
  const fields = payFields(cfg, written, vat);
  const { toPay, deposit, penalty, retention } = invoiceAmounts(cfg, fields);
  const installments = installmentsOf(fields);
  const partPaid = installmentsTotal(installments);
  const paid = cfg.paymentDateField ? fields[cfg.paymentDateField] : null;
  const lastPaid = lastPaymentOf(fields, typeof paid === 'string' ? paid : null);
  return { toPay, deposit, penalty, retention, partPaid, left: toPay === null ? null : roundAmount(toPay - partPaid), lastPaid, installments };
}

/** Somme payée, telle qu'elle s'écrit sur la facture. */
export function writtenPayment(cfg: ProcurementPieceTypeConfig, written: FieldValues, vat: Vat | null, payment: ProcurementInstallment): ProcurementInstallment {
  if (!vat) return payment;
  const x = itemVat(vat, written, cfg.amountField);
  return { date: payment.date, amount: fineAmount(convert(payment.amount, 'ttc', x.entered, x.ratio)), gross: roundAmount(payment.amount) };
}
