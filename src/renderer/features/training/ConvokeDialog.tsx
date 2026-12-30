/** « Convoquer » les personnes inscrites à une session (D-1114) : un message par personne, puis le jour d'envoi est noté sur l'inscription. */
import { eventOf } from '../../../core/domain/hours-text';
import { calledFields, convocationText, toConvoke, type SessionRow, type TrainingConfig } from '../../../core/training';
import { call } from '../../api/client';
import { formatDate } from '../../components/dates';
import { postZone } from '../../components/send-by-mail/invitation-when';
import { SendEach } from '../../components/send-by-mail/SendEach';
import type { ProjectContext } from '../types';

export function ConvokeDialog({ ctx, config, course, session, today, onClose }: { ctx: ProjectContext; config: TrainingConfig; course: string; session: SessionRow; today: string; onClose: () => void }) {
  const { subject, body } = convocationText(course, session);
  const keeps = config.registrations.emailField !== undefined;
  return (
    <SendEach
      projectId={ctx.project.id}
      title={`Convoquer à « ${course} »`}
      people={toConvoke(session).map((r) => ({ id: r.id, name: r.person, email: r.email ?? '', note: r.calledOn ? `convocation du ${formatDate(r.calledOn)}` : null }))}
      subject={subject}
      body={body}
      event={eventOf(session.date, session.end, session.hours, session.place, postZone())}
      addressNote={keeps ? 'Après l’envoi, l’adresse est gardée sur l’inscription.' : 'Les adresses saisies ici ne sont pas gardées : la méthode n’a pas de champ pour elles.'}
      onSent={async (id, email) => {
        const fields = calledFields(config, today, email);
        if (fields) await call('items.update', { id, rev: (await call('items.get', { id })).rev, fields });
      }}
      onClose={onClose}
    />
  );
}
