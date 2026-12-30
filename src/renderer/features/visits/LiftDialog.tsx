/** « Lever… » (D-791) : le jour de la levée et, si la personne le veut, comment. La date et le statut s'écrivent ensemble, ou pas du tout. */
import { useState } from 'react';
import { isIsoDate } from '../../../core/domain/dates';
import type { ReserveLine, ReservesConfig } from '../../../core/visits';
import { withBatch } from '../../api/client';
import { formatDate } from '../../components/dates';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

export function LiftDialog({ row, rev, to, config, commentRequired, today, seenOn, onClose }: { row: ReserveLine; /** Jour de la visite où la réserve a été vue. */ seenOn: string | null; /** Version lue à l'ouverture : un changement fait entre-temps n'est pas écrasé. */ rev: number; to: string; config: ReservesConfig; commentRequired: boolean; today: string; onClose: (saved: boolean) => void }) {
  const [day, setDay] = useState(today);
  const [comment, setComment] = useState('');
  const { run, error, busy } = useRunner({ once: true });
  const field = config.liftedField;
  const future = isIsoDate(day) && day > today;
  // Une levée d'avant la visite est presque toujours une faute de frappe ; elle reste possible, pour une visite mal datée (D-1259).
  const early = isIsoDate(day) && seenOn !== null && day < seenOn;
  const send = async () => {
    const saved = await run(
      () =>
        withBatch(async (call) => {
          const item = field ? await call('items.update', { id: row.id, rev, fields: { [field]: day } }) : { rev };
          return call('items.transition', { id: row.id, rev: item.rev, to, ...(comment.trim() ? { comment: comment.trim() } : {}) });
        }),
      `${row.ref} est levée.`,
    );
    if (saved) onClose(true);
  };
  return (
    <Modal
      title={`Lever la réserve ${row.ref}`}
      onClose={() => onClose(false)}
      footer={
        <>
          <Button onClick={() => onClose(false)}>Annuler</Button>
          <Button variant="primary" disabled={busy || (!!field && (!isIsoDate(day) || future)) || (commentRequired && !comment.trim())} onClick={() => void send()}>
            Lever la réserve
          </Button>
        </>
      }
    >
      <p>
        <strong>{row.title}</strong>
      </p>
      {field && (
        <FormField label="Levée le" htmlFor="visits-lifted" required error={future ? 'Ce jour n’est pas encore passé.' : undefined}>
          <input id="visits-lifted" type="date" max={today} value={day} data-autofocus="" onChange={(e) => setDay(e.target.value)} />
        </FormField>
      )}
      {field && (
        <p role="status" className="visits-late" data-early-lift hidden={!early}>
          {early && `Cette réserve a été vue le ${formatDate(seenOn)}, après ce jour. Vérifiez la date avant de continuer.`}
        </p>
      )}
      <FormField label="Commentaire" htmlFor="visits-lift-comment" required={commentRequired} hint="Exemple : « Joint refait, vu sur place ». Gardé dans l’historique de la réserve.">
        <textarea id="visits-lift-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
      </FormField>
      <ErrorBanner error={error} title="La réserve n’est pas levée." />
    </Modal>
  );
}
