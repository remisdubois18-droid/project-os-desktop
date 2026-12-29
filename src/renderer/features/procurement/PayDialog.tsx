/** Payer une facture, en une ou plusieurs fois (D-774, D-818) : la somme proposée est ce qui reste ; moins, la facture reste à payer. */
import { vatOf } from '../../../core/vat';
import { useId, useState } from 'react';
import type { ProcurementInvoiceFollowUp, ProcurementPieceRow, ProcurementPieceTypeConfig } from '../../../core/contracts/api/procurement';
import type { Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { formatMoney, roundAmount } from '../../../core/finance/format';
import { payInvoice, payPart } from '../../../core/procurement';
import { withBatch } from '../../api/client';
import { Dialog } from '../../components/gesture-dialog';
import { Money } from '../../components/money';
import { FormField } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';

export function PayDialog({ ctx, cfg, piece, follow, item, currency, onClose }: { ctx: ProjectContext; cfg: ProcurementPieceTypeConfig; piece: ProcurementPieceRow; follow: Pick<ProcurementInvoiceFollowUp, 'left' | 'toPay' | 'partPaid'>; item: Item; currency: string; onClose: (saved: boolean) => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const { left } = follow;
  const vat = vatOf(ctx.project.fields);
  // Un avoir, une facture sans montant ou déjà datée ne se découpe pas.
  const divisible = left !== null && left > 0 && piece.paidDate === null;
  const [date, setDate] = useState(piece.paidDate ?? toIsoDate(new Date()));
  const [text, setText] = useState(divisible ? String(left).replace('.', ',') : '');
  const typed = text.trim() === '' ? NaN : Number(text.replace(/\s/g, '').replace(',', '.'));
  const amount = roundAmount(typed);
  const error = !divisible ? undefined : !Number.isFinite(typed) || amount <= 0 ? 'Écrivez une somme plus grande que zéro.' : amount > left ? `Il ne reste que ${formatMoney(left)} ${currency} à payer.` : undefined;
  const part = divisible && error === undefined && amount < left;
  const send = async () => {
    const done = await runner.run(
      () => withBatch((c) => (part ? payPart(c, cfg, item, left, { date, amount }, vat) : payInvoice(c, ctx.method.definition, cfg, item, left, date, vat))),
      part ? `Paiement de ${formatMoney(amount)} ${currency} écrit. Reste ${formatMoney(roundAmount(left - amount))} ${currency}.` : `${piece.ref} est payée.`,
    );
    if (done) onClose(true);
  };
  return (
    <Dialog title={`Payer ${piece.ref}`} submit="Écrire le paiement" ready={date !== '' && error === undefined} runner={runner} onSubmit={() => void send()} onClose={() => onClose(false)}>
      <p>
        <strong>{piece.title}</strong> : <Money value={follow.partPaid > 0 ? left : follow.toPay} currency={currency} />
        {follow.partPaid > 0 && (
          <>
            {' '}
            à payer encore, sur <Money value={follow.toPay} currency={currency} />
          </>
        )}
        . L’application note le paiement, elle ne le fait pas.
      </p>
      {divisible && (
        <FormField label={`Somme payée (${currency})`} htmlFor={`${id}-amount`} required error={error} hint={part ? 'La facture restera à payer pour le reste.' : 'Écrivez moins pour payer en plusieurs fois.'}>
          <input id={`${id}-amount`} type="text" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
        </FormField>
      )}
      <FormField label={part ? 'Payé le' : 'Payée le'} htmlFor={`${id}-date`} required>
        <input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} data-autofocus="" />
      </FormField>
    </Dialog>
  );
}
