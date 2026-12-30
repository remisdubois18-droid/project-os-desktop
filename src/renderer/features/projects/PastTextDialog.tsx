/** Relire un texte gardé dans l'Historique, et le remettre (D-1362). Le texte remplacé y reste lui aussi : rien ne se perd. */
import { useId, useState } from 'react';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { firstShown, type PastText, type TextPlace } from './past-texts';
import './item-save.css';

/** Le texte d'aujourd'hui ; `closed` : pourquoi il ne se change plus. */
interface Now {
  text: string;
  label?: string;
  closed?: string;
  write: (text: string) => Promise<unknown>;
}

const GONE = 'Ce point n’est plus à l’ordre du jour : son texte se lit ici, il ne se remet plus.';
const UNSAVED = 'Ce champ a une saisie pas encore enregistrée, que la reprise effacerait. Fermez cette fenêtre et terminez-la d’abord.';
const CLOSED = 'Cette réunion ne se modifie plus : le texte se lit ici, il ne se remet plus.';

async function readNow(place: TextPlace): Promise<Now> {
  if (place.kind === 'field') {
    const { itemId, field } = place;
    const item = await call('items.get', { id: itemId });
    return { text: typeof item.fields[field] === 'string' ? item.fields[field] : '', write: (text) => call('items.update', { id: itemId, rev: item.rev, fields: { [field]: text === '' ? null : text } }) };
  }
  const { meetingId } = place;
  const detail: MeetingDetail = await call('meetings.get', { meetingId });
  const closed = detail.editable.content ? {} : { closed: CLOSED };
  if (place.kind === 'notes') return { text: detail.generalNotes, ...closed, write: (generalNotes) => call('meetings.updateNotes', { meetingId, generalNotes, before: detail.generalNotes }) };
  if (place.kind === 'briefing') return { text: detail.briefing ?? '', ...(detail.editable.agenda ? {} : { closed: CLOSED }), write: (briefing) => call('meetings.updateBriefing', { meetingId, briefing, before: detail.briefing ?? '' }) };
  const point = detail.agenda.find((p) => p.id === place.agendaId);
  if (!point) return { text: '', closed: GONE, write: () => Promise.resolve() };
  return { text: point.notes, label: `Notes du point « ${point.title} »`, ...closed, write: (notes) => call('meetings.updateAgendaPoint', { id: point.id, notes, notesBefore: point.notes }) };
}

/** `now`, `isUnsaved` et `onTake` : la fiche ouverte tient elle-même son texte, avec ce qui y est tapé. */
export function PastTextDialog({ past, when, now: open, isUnsaved = false, onTake, onClose }: { past: PastText; when: string; now?: string | undefined; isUnsaved?: boolean; onTake?: ((text: string) => void) | undefined; onClose: () => void }) {
  const name = useId();
  const runner = useRunner({ once: true });
  const q = useQuery<Now>(() => (onTake ? Promise.resolve({ text: open ?? '', ...(isUnsaved ? { closed: UNSAVED } : {}), write: (text) => Promise.resolve(onTake(text)) }) : readNow(past.place)), [past, open, isUnsaved]);
  const [chosen, setChosen] = useState<'before' | 'after' | null>(null);
  const now = q.data;
  /** Le texte d'aujourd'hui à l'ouverture de cette fenêtre : un collègue a pu en écrire un autre depuis. */
  const [first, setFirst] = useState<string | null>(null);
  if (now && first === null) setFirst(now.text);
  const hasMoved = now !== undefined && now !== null && first !== null && now.text !== first;
  const side = chosen ?? firstShown(past, now?.text ?? '');
  const text = past[side];
  const label = now?.label ?? past.label;
  const take = async () => {
    const done = await runner.run(async () => {
      await now!.write(text);
      return true;
    }, `${label} : texte repris. Celui d’avant reste dans l’Historique.`, q.reload);
    if (done) onClose();
  };
  const isSame = now?.text === text;
  return (
    <Modal
      title={label}
      onClose={onClose}
      ownQuestion
      footer={
        <>
          <Button onClick={onClose}>Fermer</Button>
          {!now?.closed && (
            <Button variant="primary" disabled={!now || isSame || runner.busy} onClick={() => void take()}>
              Reprendre ce texte
            </Button>
          )}
        </>
      }
    >
      <ErrorBanner error={runner.error ?? q.error} />
      <fieldset className="past-text-choice">
        <legend>Le texte, changé {when}</legend>
        {(['after', 'before'] as const).map((s) => (
          <label key={s} className="checkbox">
            <input type="radio" name={name} checked={side === s} onChange={() => setChosen(s)} />
            {s === 'after' ? 'Après ce changement' : 'Avant ce changement'}
          </label>
        ))}
      </fieldset>
      {!now && !q.error && <Spinner />}
      <div className="past-text" tabIndex={0} role="region" aria-label={side === 'after' ? 'Texte après ce changement' : 'Texte avant ce changement'}>
        {text === '' ? <span className="muted">Aucun texte.</span> : text}
      </div>
      {now && (
        <p className={hasMoved ? 'small' : 'muted small'} role="status">
          {now.closed ?? (isSame ? 'C’est déjà le texte d’aujourd’hui.' : hasMoved ? 'Le texte d’aujourd’hui vient de changer. Celui que vous lisez ici le remplacera. L’autre reste dans l’Historique.' : 'Il remplacera le texte d’aujourd’hui, qui reste dans l’Historique.')}
        </p>
      )}
    </Modal>
  );
}
