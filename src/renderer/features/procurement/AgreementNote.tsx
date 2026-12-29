/** Montant changé depuis l'accord (D-817) : ce qui a été accordé, ce qui l'est maintenant, et le geste qui redonne l'accord. */
import { useState } from 'react';
import type { ProcurementAgreementChange, ProcurementPieceRow } from '../../../core/contracts/api/procurement';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { Dialog } from '../../components/gesture-dialog';
import { Money } from '../../components/money';
import { Button } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

export function AgreementNote({ change, currency, piece, item, may }: { change: ProcurementAgreementChange; currency: string; piece: ProcurementPieceRow; item: Item | undefined; may: boolean }) {
  const [open, setOpen] = useState(false);
  const runner = useRunner({ once: true });
  const confirm = async () => {
    const done = await runner.run(
      () => call('procurement.confirmAmount', { itemId: piece.id, rev: item!.rev, amount: change.now }),
      ({ reserve }) => `Accord redonné pour ${piece.ref}.${reserve ? ` ${reserve}` : ''}`,
    );
    if (done) setOpen(false);
  };
  return (
    <div className="small" data-agreement="changed">
      <span className="text-warning">
        Montant changé depuis l’accord : <Money value={change.agreed} currency={currency} /> accordé, <Money value={change.now} currency={currency} /> maintenant.
      </span>{' '}
      {may && item && (
        <Button size="sm" onClick={() => setOpen(true)}>
          Redonner l’accord…<span className="sr-only"> {piece.ref}</span>
        </Button>
      )}
      {open && (
        <Dialog title={`Redonner l’accord pour ${piece.ref}`} submit="Donner l’accord" ready runner={runner} onSubmit={() => void confirm()} onClose={() => setOpen(false)}>
          <p>
            <strong>{piece.title}</strong> : accord donné par {change.by} le {formatDateFr(toIsoDate(new Date(change.at)))} pour <Money value={change.agreed} currency={currency} />.
          </p>
          <p>
            Le montant est maintenant de <Money value={change.now} currency={currency} />
            {change.changedBy ? `, changé par ${change.changedBy}` : ''}.
          </p>
        </Dialog>
      )}
    </div>
  );
}
