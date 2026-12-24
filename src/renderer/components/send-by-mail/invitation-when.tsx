/**
 * Horaire et lieu d'une invitation, repris de la réunion (connecteurs-13), pour les deux panneaux qui invitent : messagerie du
 * projet et Outlook. Règles : `core/connectors/invitation-when.ts`. Sans saisie, les champs suivent la réunion ; une saisie est
 * gardée telle quelle, avec le fuseau qu'elle avait, et l'écart avec la réunion est dit.
 */
import { useState } from 'react';
import { meetingPlace, whenGap, whenHint, type InvitationFacts, type InvitationWhen, type MeetingWhen } from '../../../core/connectors/invitation-when';
import type { MeetingHours } from '../../../core/contracts/api/meetings';
import type { FieldValues } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button } from '../ui';

/** Ce que la réunion donne à son invitation. */
export interface MeetingForInvitation {
  /** Valeur du champ de date. */
  date: unknown;
  hours: MeetingHours | null;
  reading: 'reading' | 'unreadable' | null;
  place: string;
  accessLink: string | null;
}

export const postZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** Date, heures et lieu lus ensemble, pour ne jamais mêler deux états de la réunion ; avant la lecture, la date de l'écran. */
export function useMeetingForInvitation(p: { meetingId: string; type: ObjectTypeDef | undefined; fields: FieldValues | undefined }): MeetingForInvitation {
  const read = useQuery(() => call('meetings.get', { meetingId: p.meetingId }), [p.meetingId]);
  const d = read.data?.meeting.id === p.meetingId ? read.data : undefined;
  if (d) return { date: d.date, hours: d.hours ?? null, reading: null, place: meetingPlace({ type: p.type, fields: d.meeting.fields, accessLink: d.accessLink }), accessLink: d.accessLink ?? null };
  return { date: p.type?.roles?.date ? p.fields?.[p.type.roles.date] : undefined, hours: null, reading: read.failed ? 'unreadable' : 'reading', place: '', accessLink: null };
}

export interface InvitationTimes {
  when: InvitationWhen;
  hint: string;
  gap: string | null;
  set: (part: Partial<Pick<InvitationWhen, 'date' | 'start' | 'end'>>) => void;
  /** Abandonne la saisie : les champs suivent de nouveau la réunion. */
  resume: () => void;
}

export function useInvitationTimes(meeting: MeetingWhen, stationZone: string): InvitationTimes {
  const [typed, setTyped] = useState<InvitationWhen | null>(null);
  const when = typed ?? meeting.when;
  return {
    when,
    hint: whenHint(when, meeting, stationZone),
    gap: whenGap(typed, meeting),
    // Le fuseau montré au moment de la saisie est gardé avec elle : une heure ne change jamais de fuseau sans un geste.
    set: (part) => setTyped((t) => ({ ...(t ?? meeting.when), ...part })),
    resume: () => setTyped(null),
  };
}

/** Jour, heures, fuseau et lieu qui partent, lus dans l'aperçu exact et montrés avant l'accord. */
export function InvitationFactsLine({ facts }: { facts: InvitationFacts }) {
  return (
    <>
      <p className="small" data-send-mail-when>
        <strong>{facts.when}</strong>
      </p>
      <p className="small" data-send-mail-place>
        {facts.place ? `Lieu : ${facts.place}` : 'Sans lieu'}
      </p>
    </>
  );
}

export function InvitationGap({ times, disabled }: { times: InvitationTimes; disabled: boolean }) {
  if (!times.gap) return null;
  return (
    <p className="small" role="status" data-invitation-gap>
      {times.gap} L’invitation partira avec l’horaire saisi ici.{' '}
      <Button size="sm" disabled={disabled} onClick={times.resume}>
        Reprendre l’horaire de la réunion
      </Button>
    </p>
  );
}
