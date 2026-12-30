/** « Inviter » (D-1113) : à tout l'événement ou à un temps du programme ; un message par personne, puis l'envoi est noté sur la fiche. */
import { useState } from 'react';
import { deliverableMove } from '../../../core/deliverables/follow-up';
import { eventOf } from '../../../core/domain/hours-text';
import { GUEST_STATUS_LABELS, invitationDraft, invitedFields, toInvite, type GuestsOverview, type GuestsPart, type Moment } from '../../../core/guests';
import { call } from '../../api/client';
import { formatDate } from '../../components/dates';
import { postZone } from '../../components/send-by-mail/invitation-when';
import { SendEach } from '../../components/send-by-mail/SendEach';
import { plural } from '../../components/text';
import { Button, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';

export function InviteDialog({ ctx, config, overview, moments, today, onClose }: { ctx: ProjectContext; config: GuestsPart; overview: GuestsOverview; moments: readonly Moment[]; today: string; onClose: () => void }) {
  const [at, setAt] = useState('');
  // Sans programme, il n'y a rien à choisir.
  const [ready, setReady] = useState(moments.length === 0);
  const moment = moments.find((m) => m.id === at) ?? null;
  // Liste de l'ouverture : chaque envoi noté changerait sinon les personnes sous les yeux.
  const [people, setPeople] = useState(() => toInvite(overview, null));
  if (!ready) {
    const list = toInvite(overview, moment?.id ?? null);
    return (
      <Modal
        title="Inviter"
        onClose={onClose}
        footer={
          <>
            <Button onClick={onClose}>Annuler</Button>
            <Button
              variant="primary"
              disabled={list.length === 0}
              onClick={() => {
                setPeople(list);
                setReady(true);
              }}
            >
              Préparer l’invitation
            </Button>
          </>
        }
      >
        <FormField label="Inviter à" htmlFor="guests-invite-at">
          <select id="guests-invite-at" value={at} onChange={(e) => setAt(e.target.value)}>
            <option value="">Tout l’événement</option>
            {moments.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
                {m.date ? `, ${formatDate(m.date)}` : ''}
              </option>
            ))}
          </select>
        </FormField>
        <p className="small" role="status">
          {plural(list.length, 'personne concernée', 'personnes concernées', 'Personne')}.
        </p>
      </Modal>
    );
  }
  const { subject, body } = invitationDraft(ctx.project.name, moment, moments);
  return (
    <SendEach
      projectId={ctx.project.id}
      title={`Inviter à « ${moment?.title ?? ctx.project.name} »`}
      people={people.map((g) => ({
        id: g.id,
        name: g.organisation ? `${g.name}, ${g.organisation}` : g.name,
        email: g.email ?? '',
        // Invitée à une partie seulement, une personne n'est pas cochée d'avance pour tout l'événement : le message en dirait trop.
        note: !moment && g.momentIds.length > 0 ? `seulement : ${moments.filter((m) => g.momentIds.includes(m.id)).map((m) => m.title).join(', ') || 'une partie'}` : g.invitedOn ? `invitation du ${formatDate(g.invitedOn)}` : g.status === 'to_invite' ? null : GUEST_STATUS_LABELS[g.status].toLowerCase(),
      }))}
      subject={subject}
      body={body}
      event={moment ? eventOf(moment.date, null, moment.hours, moment.room, postZone()) : null}
      addressNote={config.emailField ? 'Après l’envoi, l’adresse est gardée sur la fiche de l’invité.' : 'Les adresses saisies ici ne sont pas gardées : la méthode n’a pas de champ pour elles.'}
      onSent={async (id, email) => {
        let item = await call('items.get', { id });
        const fields = invitedFields(config, today, email);
        if (Object.keys(fields).length > 0) item = await call('items.update', { id, rev: item.rev, fields });
        // Une réponse déjà donnée reste : seul « à inviter » avance.
        if (people.find((g) => g.id === id)?.status === 'to_invite' && item.state !== config.invitedState && deliverableMove(ctx.method.definition, item, config.invitedState) === 'direct')
          await call('items.transition', { id, rev: item.rev, to: config.invitedState });
      }}
      onClose={onClose}
    />
  );
}
