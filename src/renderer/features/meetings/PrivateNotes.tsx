/**
 * Notes privées de l'animateur (mandat D-288, tranche r3-avant ; RD-2g, décision D-299 du propriétaire).
 *
 * Dans la Tenue, sous les notes d'un point et sous les notes générales, une zone à part, au libellé sans ambiguïté :
 * « Notes privées (restent sur ce poste, jamais dans le compte rendu) ». Elle est lue à part (`meetings.privateNotes`) et
 * enregistrée à part (`meetings.savePrivateNotes`, propre au poste, sans Journal) ; elle n'a **pas** de bouton
 * « Proposer… » (aucun extrait d'une note privée ne part dans une proposition). Une saisie pas encore enregistrée est gardée comme les
 * autres notes (`useSelfSavingText`) : sa copie de secours reste elle aussi sur ce poste, hors du Journal et de tout export.
 */
import { PRIVATE_NOTE_MAX, type MeetingPrivateNotes } from '../../../core/contracts/api/meetings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { useSelfSavingText } from './self-saving';
import { RecoveredBanner } from './RecoveredBanner';
import './before-session.css';

export const PRIVATE_NOTES_TEXTS = {
  label: 'Notes privées (restent sur ce poste, jamais dans le compte rendu)',
  generalLabel: 'Notes privées générales (restent sur ce poste, jamais dans le compte rendu)',
  hint: 'Pour vous seul : jamais reprises dans le brouillon, la version publiée, un export, la recherche ni une demande à l’IA. Gardées par la sauvegarde complète de ce poste.',
  save: 'Enregistrer la note privée',
  saved: 'Note privée enregistrée sur ce poste',
} as const;

/** Notes privées de la réunion. */
export function usePrivateNotes(meetingId: string) {
  return useQuery(() => call('meetings.privateNotes', { meetingId }), [meetingId]);
}

/** Texte enregistré d'un point (`agendaId`) ou de la note générale (`null`). */
export function privateTextOf(notes: MeetingPrivateNotes | undefined, agendaId: string | null): string {
  if (!notes) return '';
  return agendaId === null ? notes.general : (notes.points.find((p) => p.agendaId === agendaId)?.text ?? '');
}

interface PrivateNoteProps {
  meetingId: string;
  agendaId: string | null;
  /** `undefined` : pas encore lues, rien ne se saisit. */
  notes: MeetingPrivateNotes | undefined;
  editable: boolean;
  idSuffix: string;
  onSaved: () => void;
}

/** La saisie n'est ouverte, et sa copie de secours comparée, qu'une fois la note enregistrée connue. */
export function PrivateNoteField({ notes, ...rest }: PrivateNoteProps) {
  const id = `meetings-private-${rest.idSuffix}`;
  return (
    <div className="meetings-private" data-private-notes={rest.agendaId ?? 'general'}>
      <label htmlFor={id} className="meetings-private-label">
        {rest.agendaId === null ? PRIVATE_NOTES_TEXTS.generalLabel : PRIVATE_NOTES_TEXTS.label}
      </label>
      <p id={`${id}-hint`} className="small muted">
        {PRIVATE_NOTES_TEXTS.hint}
      </p>
      {notes ? <PrivateNoteText {...rest} id={id} saved={privateTextOf(notes, rest.agendaId)} /> : <textarea id={id} rows={2} value="" disabled readOnly aria-describedby={`${id}-hint`} />}
    </div>
  );
}

function PrivateNoteText({ meetingId, agendaId, saved, editable, id, onSaved }: Omit<PrivateNoteProps, 'notes'> & { id: string; saved: string }) {
  const text = useSelfSavingText(agendaId === null ? `private-general:${meetingId}` : `private:${agendaId}`, saved, {
    editable,
    send: (value) => call('meetings.savePrivateNotes', { meetingId, agendaId, text: value }).then(onSaved),
  });
  const toast = useToast();
  // Des espaces seuls ne font pas une note : enregistrés, ils retirent celle qui y était.
  const dirty = text.dirty && !!(text.value.trim() || saved);
  const save = () => void text.save().then((ok) => ok && toast.success(PRIVATE_NOTES_TEXTS.saved));
  return (
    <>
      {text.recovered && editable && <RecoveredBanner what={agendaId === null ? 'note privée générale' : 'note privée de ce point'} copy={text.recovered} onRestore={text.restore} onDiscard={text.discard} />}
      <textarea id={id} rows={2} maxLength={PRIVATE_NOTE_MAX} value={text.value} disabled={!editable} aria-describedby={`${id}-hint`} onChange={(e) => text.setValue(e.target.value)} onBlur={(e) => !(e.relatedTarget as HTMLElement | null)?.closest('[data-note-save]') && void text.save()} />
      <ErrorBanner error={text.error} />
      {editable && (
        <div className="meetings-point-tools">
          <Button size="sm" disabled={!dirty} onClick={save} data-private-save data-note-save>
            {PRIVATE_NOTES_TEXTS.save}
          </Button>
          {dirty && <span className="small meetings-dirty">Modifications non enregistrées</span>}
        </div>
      )}
    </>
  );
}
