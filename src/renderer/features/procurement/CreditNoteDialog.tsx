/** Ajouter l'avoir d'un fournisseur sur une facture (D-1215) : la somme s'écrit sans signe, l'avoir la porte en moins. */
import { useId, useState } from 'react';
import type { ProcurementPieceRow, ProcurementPieceTypeConfig } from '../../../core/contracts/api/procurement';
import type { Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { TEXT_MAX } from '../../../core/domain/fields';
import { findType } from '../../../core/domain/method-model';
import { formatMoney, roundAmount } from '../../../core/finance/format';
import { addCreditNote, leftOnInvoice, num } from '../../../core/procurement';
import { basisCurrency, itemVat, vatOf } from '../../../core/vat';
import { withBatch } from '../../api/client';
import { Dialog } from '../../components/gesture-dialog';
import { NOT_A_NUMBER, readNumber, unreadable } from '../../components/number-text';
import { FormField } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';

export function CreditNoteDialog({ ctx, cfg, piece, item, currency, onClose }: { ctx: ProjectContext; cfg: ProcurementPieceTypeConfig; piece: ProcurementPieceRow; item: Item; currency: string; onClose: (saved: boolean) => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const vat = vatOf(ctx.project.fields);
  // TVA gérée : la somme s'écrit comme la facture, en HT ou en TTC.
  const unit = vat ? basisCurrency(currency, itemVat(vat, item.fields, cfg.amountField).entered) : currency;
  const billed = num(item.fields, cfg.amountField);
  const [title, setTitle] = useState(`Avoir sur ${piece.title}`.slice(0, TEXT_MAX));
  const [text, setText] = useState('');
  const [date, setDate] = useState(toIsoDate(new Date()));
  const typed = readNumber(text);
  const amount = typed === null ? null : roundAmount(typed);
  const error = unreadable(text) ? NOT_A_NUMBER : amount !== null && amount <= 0 ? 'Écrivez la somme sans le signe moins, plus grande que zéro.' : undefined;
  const more = amount !== null && billed !== null && billed > 0 && amount > billed;
  const send = async () => {
    const done = await runner.run(
      () => withBatch((c) => addCreditNote(c, ctx.project.id, cfg, item, { title: title.trim(), amount: amount!, date }, vat)),
      (made) => {
        const type = findType(ctx.method.definition, cfg.typeKey);
        const lost = leftOnInvoice(cfg, item, made).map((k) => `« ${type?.fields.find((f) => f.key === k)?.label ?? k} »`);
        return `Avoir ${made.ref} ajouté : ${formatMoney(-amount!)} ${unit}.${lost.length > 0 ? ` À la corbeille, donc non repris de la facture : ${lost.join(', ')}.` : ''}`;
      },
    );
    if (done) onClose(true);
  };
  return (
    <Dialog title={`Ajouter un avoir sur ${piece.ref}`} submit="Ajouter l’avoir" ready={title.trim() !== '' && amount !== null && error === undefined && (!cfg.dateField || date !== '')} runner={runner} onSubmit={() => void send()} onClose={() => onClose(false)}>
      <p>
        <strong>{piece.title}</strong>
        {billed !== null && ` : ${formatMoney(billed)} ${unit}`}. L’avoir vient en moins dans les achats et le budget. Il garde la commande, le fournisseur et la ligne de budget de la facture, qui ne change pas.
      </p>
      <FormField label={`Somme rendue (${unit})`} htmlFor={`${id}-amount`} required error={error} hint={more ? `C’est plus que la facture (${formatMoney(billed)} ${unit}). Vérifiez avant d’ajouter.` : undefined}>
        <input id={`${id}-amount`} type="text" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} data-autofocus="" />
      </FormField>
      <FormField label="Nom de l’avoir" htmlFor={`${id}-title`} required hint="Ajoutez son numéro si vous l’avez.">
        <input id={`${id}-title`} value={title} maxLength={TEXT_MAX} onChange={(e) => setTitle(e.target.value)} />
      </FormField>
      {cfg.dateField && (
        <FormField label="Date de l’avoir" htmlFor={`${id}-date`} required>
          <input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
      )}
    </Dialog>
  );
}
