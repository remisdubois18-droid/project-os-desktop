/**
 * Payer une facture, en une ou plusieurs fois (D-774, D-818) : la somme proposée est ce qui reste ; moins, la facture reste à payer. Un avoir
 * (D-1215) se règle en une fois, remboursé ou déduit. Un paiement noté est un paiement fait : son jour est passé (D-1221).
 */
import { vatOf } from '../../../core/vat';
import { useId, useState } from 'react';
import type { ProcurementInvoiceFollowUp, ProcurementPieceRow, ProcurementPieceTypeConfig } from '../../../core/contracts/api/procurement';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr, isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { formatMoney, roundAmount } from '../../../core/finance/format';
import { payInvoice, payPart } from '../../../core/procurement';
import { withBatch } from '../../api/client';
import { Dialog, NOT_PASSED } from '../../components/gesture-dialog';
import { Money } from '../../components/money';
import { NOT_A_NUMBER, readNumber, unreadable, writtenNumber } from '../../components/number-text';
import { FormField } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';

export function PayDialog({ ctx, cfg, piece, follow, twins, item, currency, onClose }: { ctx: ProjectContext; cfg: ProcurementPieceTypeConfig; piece: ProcurementPieceRow; follow: Pick<ProcurementInvoiceFollowUp, 'left' | 'toPay' | 'partPaid'>; twins: readonly ProcurementPieceRow[]; item: Item; currency: string; onClose: (saved: boolean) => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const { left } = follow;
  const vat = vatOf(ctx.project.fields);
  // Un avoir, une facture sans montant ou déjà datée ne se découpe pas.
  const divisible = left !== null && left > 0 && piece.paidDate === null;
  const [date, setDate] = useState(piece.paidDate ?? toIsoDate(new Date()));
  const [text, setText] = useState(divisible ? writtenNumber(left) : '');
  const amount = roundAmount(readNumber(text) ?? 0);
  const today = toIsoDate(new Date());
  const future = date > today;
  const early = !future && isIsoDate(date) && piece.date !== null && date < piece.date;
  const credit = piece.credit === true;
  const error = !divisible ? undefined : unreadable(text) ? NOT_A_NUMBER : amount <= 0 ? 'Écrivez une somme plus grande que zéro.' : amount > left ? `Il ne reste que ${formatMoney(left)} ${currency} à payer.` : undefined;
  const part = divisible && error === undefined && amount < left;
  const send = async () => {
    const done = await runner.run(
      () => withBatch((c) => (part ? payPart(c, cfg, item, left, { date, amount }, vat) : payInvoice(c, ctx.method.definition, cfg, item, left, date, vat))),
      part ? `Paiement de ${formatMoney(amount)} ${currency} écrit. Reste ${formatMoney(roundAmount(left - amount))} ${currency}.` : credit ? `L’avoir ${piece.ref} est réglé.` : `${piece.ref} est payée.`,
    );
    if (done) onClose(true);
  };
  return (
    <Dialog title={credit ? `Régler l’avoir ${piece.ref}` : `Payer ${piece.ref}`} submit={credit ? 'Écrire la date' : 'Écrire le paiement'} ready={isIsoDate(date) && !future && error === undefined} runner={runner} onSubmit={() => void send()} onClose={() => onClose(false)}>
      <p>
        <strong>{piece.title}</strong> : <Money value={follow.partPaid > 0 ? left : follow.toPay} currency={currency} />
        {follow.partPaid > 0 && (
          <>
            {' '}
            à payer encore, sur <Money value={follow.toPay} currency={currency} />
          </>
        )}
        . {credit ? 'Notez le jour où le fournisseur a rendu cette somme, ou celui où elle a été déduite d’un paiement.' : 'L’application note le paiement, elle ne le fait pas.'}
      </p>
      {twins.length > 0 && (
        <p className="text-warning" data-testid="same-number">
          Même numéro que {twins.map((t) => `${t.ref}${t.paidDate ? ` (payée le ${formatDateFr(t.paidDate)})` : ''}`).join(', ')}. Vérifiez que ce n’est pas la même facture.
        </p>
      )}
      {divisible && (
        <FormField label={`Somme payée (${currency})`} htmlFor={`${id}-amount`} required error={error} hint={part ? 'La facture restera à payer pour le reste.' : 'Écrivez moins pour payer en plusieurs fois.'}>
          <input id={`${id}-amount`} type="text" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
        </FormField>
      )}
      <FormField label={credit ? 'Réglé le' : part ? 'Payé le' : 'Payée le'} htmlFor={`${id}-date`} required error={future ? NOT_PASSED : undefined} hint={early ? `C’est avant la date de ${credit ? 'l’avoir' : 'la facture'} (${formatDateFr(piece.date!)}). Vérifiez avant d’écrire.` : undefined}>
        <input id={`${id}-date`} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} data-autofocus="" />
      </FormField>
    </Dialog>
  );
}
