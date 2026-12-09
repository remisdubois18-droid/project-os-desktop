/**
 * Notes privées de l'animateur (mandat D-288, tranche r3-avant ; RD-2g, décision D-299 du propriétaire).
 *
 * Dans la Tenue, sous les notes d'un point et sous les notes générales, une zone à part, au libellé sans ambiguïté :
 * « Notes privées (restent sur ce poste, jamais dans le compte rendu) ». Elle est lue à part (`meetings.privateNotes`) et
 * enregistrée à part (`meetings.savePrivateNotes`, propre au poste, non captée, sans Journal) ; elle n'a **pas** de bouton
 * « Proposer… » (aucun extrait d'une note privée ne part dans une proposition). Aucune copie locale de secours : le texte
 * enregistré est relu de l'espace du poste (sauvegarde complète comprise).
 */
import { useEffect, useState } from 'react';
import { PRIVATE_NOTE_MAX, type MeetingPrivateNotes } from '../../../core/contracts/api/meetings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { Button, ErrorBanner } from '../../components/ui';
import { useRunner } from './common';
import './before-session.css';

export const PRIVATE_NOTES_TEXTS = {
  label: 'Notes privées (restent sur ce poste, jamais dans le compte rendu)',
  generalLabel: 'Notes privées générales (restent sur ce poste, jamais dans le compte rendu)',
  hint: 'Pour vous seul : jamais reprises dans le brouillon, la version publiée, un export, la recherche ni une demande à l’IA. Gardées par la sauvegarde complète de ce poste.',
  save: 'Enregistrer la note privée',
  saved: 'Note privée enregistrée sur ce poste',
  unavailable: 'Notes privées indisponibles en espace d’équipe : d’autres comptes pourraient les lire sur ce poste.',
} as const;

/** Notes privées de la réunion (lecture sans refus inscrit ; `null` : le compte ne peut pas les lire). */
export function usePrivateNotes(meetingId: string, projectId: string) {
  return useQuery(() => callIfAllowed('meetings.privateNotes', { meetingId }, projectId), [meetingId]);
}

/** Texte enregistré d'un point (`agendaId`) ou de la note générale (`null`). */
export function privateTextOf(notes: MeetingPrivateNotes | null | undefined, agendaId: string | null): string {
  if (!notes) return '';
  return agendaId === null ? notes.general : (notes.points.find((p) => p.agendaId === agendaId)?.text ?? '');
}

export function PrivateNoteField({
  meetingId,
  agendaId,
  notes,
  editable,
  idSuffix,
  onSaved,
}: {
  meetingId: string;
  agendaId: string | null;
  /** `undefined` : en lecture ; `null` : illisible pour ce compte (rien n'est montré). */
  notes: MeetingPrivateNotes | null | undefined;
  editable: boolean;
  idSuffix: string;
  onSaved: () => void;
}) {
  const saved = privateTextOf(notes, agendaId);
  const [value, setValue] = useState(saved);
  useEffect(() => setValue(saved), [saved]);
  const { run, error, busy } = useRunner();
  if (notes === null) return null;
  const id = `meetings-private-${idSuffix}`;
  const label = agendaId === null ? PRIVATE_NOTES_TEXTS.generalLabel : PRIVATE_NOTES_TEXTS.label;
  if (notes && !notes.available) {
    return (
      <p className="small muted meetings-private" data-private-notes="indisponible">
        {PRIVATE_NOTES_TEXTS.unavailable}
      </p>
    );
  }
  const dirty = value !== saved;
  const save = () =>
    void run(() => call('meetings.savePrivateNotes', { meetingId, agendaId, text: value }), PRIVATE_NOTES_TEXTS.saved).then((r) => {
      if (r) onSaved();
    });
  return (
    <div className="meetings-private" data-private-notes={agendaId ?? 'general'}>
      <label htmlFor={id} className="meetings-private-label">
        {label}
      </label>
      <p id={`${id}-hint`} className="small muted">
        {PRIVATE_NOTES_TEXTS.hint}
      </p>
      <textarea id={id} rows={2} maxLength={PRIVATE_NOTE_MAX} value={value} disabled={!editable || notes === undefined} aria-describedby={`${id}-hint`} onChange={(e) => setValue(e.target.value)} />
      <ErrorBanner error={error} />
      {editable && (
        <div className="meetings-point-tools">
          <Button size="sm" disabled={!dirty || busy} onClick={save} data-private-save>
            {PRIVATE_NOTES_TEXTS.save}
          </Button>
          {dirty && <span className="small meetings-dirty">Modifications non enregistrées</span>}
        </div>
      )}
    </div>
  );
}
