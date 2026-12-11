/**
 * Mandat D-288, suites-cr (D-310 Q6) : bouton « Ajouter les participants » d'un formulaire d'envoi du compte rendu. Il lit les
 * participants de la réunion (lecture sans trace, omise si non permise), ajoute leurs adresses connues aux destinataires et
 * dit combien de participants n'ont pas d'adresse. Rien n'est gardé par l'écran ; rien ne part sans l'aperçu et l'accord.
 */
import { useState } from 'react';
import { addParticipantAddresses, participantsAddedMessage } from '../../../core/meetings/participants-mail';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../permissions';
import { Button } from '../ui';

export function AddParticipants(props: { projectId: string; meetingId: string; value: string; onChange: (text: string) => void; disabled?: boolean | undefined }) {
  const detail = useQuery(
    () => callIfAllowed('meetings.get', { meetingId: props.meetingId }, props.projectId),
    [props.meetingId, props.projectId],
    (n) => n.some((x) => x.entityId === props.meetingId || x.action.startsWith('access.') || x.entityKind.startsWith('access_')),
  );
  const [notice, setNotice] = useState<string | null>(null);
  const participants = detail.data?.participants;
  if (!participants) return null;
  const add = () => {
    const r = addParticipantAddresses(props.value, participants);
    props.onChange(r.text);
    setNotice(null);
    setTimeout(() => setNotice(participantsAddedMessage(r, participants.length)), 50);
  };
  return (
    <div className="send-mail-participants">
      <Button size="sm" disabled={props.disabled === true} onClick={add} data-add-participants>
        Ajouter les participants
      </Button>
      {/* Zone d'annonce permanente : le message est lu à chaque geste, même identique au précédent. */}
      <p role="status" className="small" data-add-participants-notice>
        {notice}
      </p>
    </div>
  );
}
