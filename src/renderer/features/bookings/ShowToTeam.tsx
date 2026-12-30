/** Réservations faites avant l'équipe (D-1210) : la salle s'y voit libre, tant que la personne ne les montre pas. */
import { useState } from 'react';
import { BUSY_LABEL } from '../../../core/bookings';
import { bookingLine } from '../../../core/bookings/words';
import type { Booking } from '../../../core/contracts/api/bookings';
import { plural } from '../../../core/domain/text';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import { Button, Modal } from '../../components/ui';

const LISTED = 10;

export function ShowToTeam() {
  const q = useQuery(() => call('bookings.hiddenFromTeam', {}), []);
  const [open, setOpen] = useState(false);
  const hidden = (q.data ?? []).filter((b) => b.may === 'change');
  if (hidden.length === 0) return null;
  return (
    <>
      <p className="bookings-warning" role="status" data-testid="bookings-hidden">
        {plural(hidden.length, 'réservation que vous avez faite avant l’équipe ne se voit', 'réservations que vous avez faites avant l’équipe ne se voient')} pas chez vos collègues : la salle ou le matériel leur paraît libre.{' '}
        <Button size="sm" onClick={() => setOpen(true)}>
          Montrer à l’équipe…
        </Button>
      </p>
      {open && <ShowDialog hidden={hidden} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShowDialog({ hidden, onClose }: { hidden: readonly Booking[]; onClose(): void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(true);
  const [sending, setSending] = useState(false);
  const show = async () => {
    setSending(true);
    try {
      const { length } = await call('bookings.showToTeam', { busy });
      toast.success(`${plural(length, 'réservation se voit', 'réservations se voient')} maintenant dans toute l’équipe.`);
      onClose();
    } catch (e) {
      toast.error('Rien n’a été montré.', [refusalText(toApiError(e))]);
      setSending(false);
    }
  };
  return (
    <Modal
      title="Montrer ces réservations à l’équipe ?"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Garder pour moi</Button>
          <Button variant="primary" disabled={sending} onClick={() => void show()}>
            Montrer à l’équipe
          </Button>
        </>
      }
    >
      <ul>
        {hidden.slice(0, LISTED).map((b) => (
          <li key={b.id}>
            {b.thingName} : {bookingLine(b)}
          </li>
        ))}
        {hidden.length > LISTED && <li>et {plural(hidden.length - LISTED, 'autre', 'autres')}</li>}
      </ul>
      <fieldset className="bookings-shown">
        <legend>Ce que vos collègues liront</legend>
        <label className="checkbox">
          <input type="radio" name="bookings-shown" checked={busy} onChange={() => setBusy(true)} /> Votre nom et « {BUSY_LABEL} ». Ce mot remplace le motif, ici aussi.
        </label>
        <label className="checkbox">
          <input type="radio" name="bookings-shown" checked={!busy} onChange={() => setBusy(false)} /> Votre nom et le motif, tel que vous l’avez écrit.
        </label>
      </fieldset>
    </Modal>
  );
}
