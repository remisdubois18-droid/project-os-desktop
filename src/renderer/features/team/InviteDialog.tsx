/** Inviter une personne, ou ajouter un ordinateur à un membre : le choix, puis le code, montré une seule fois. */
import { useId, useState, type FormEvent } from 'react';
import type { TeamActiveView, TeamExchangeView, TeamMemberView, TeamResults } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { useLockGuard } from '../../components/leave-guard';
import { usePeopleChanged } from '../../components/people-context';
import { PersonInput } from '../../components/PersonInput';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, FormField, formatDateTime, Modal } from '../../components/ui';
import { PlaceLine } from './PlaceLine';
import { stay, useTeamRunner } from './use-team';

type Invited = TeamResults['team.invite'];

function CodeStep({ invited, arrived, place, onClose }: { invited: Invited; arrived: boolean; place: TeamExchangeView['place']; onClose: () => void }) {
  const onServer = place?.kind === 'server';
  const toast = useToast();
  const runner = useTeamRunner();
  const copy = () =>
    runner.run(
      () => call('shell.copySecret', { secret: invited.code }),
      ({ clearAfterSeconds }) => `Code copié. Collez-le ${clearAfterSeconds === 60 ? 'dans la minute' : `dans les ${clearAfterSeconds} secondes`} : il sera ensuite effacé.`,
    );
  /** Échap, la croix ou un clic à côté : le code serait perdu sans avoir servi. */
  const leave = async () => {
    const ok = await askConfirm({ title: 'Avez-vous donné ce code ?', message: 'Il ne sera plus montré. Sans lui, il faudra annuler l’invitation et en faire une autre.', confirmLabel: 'Oui, fermer', cancelLabel: 'Revoir le code' });
    if (ok) onClose();
  };
  return (
    <Modal
      title={`Code pour ${invited.invitation.name}`}
      onClose={() => void leave()}
      footer={
        <>
          <Button variant="primary" onClick={() => void copy()} data-autofocus>
            Copier le code
          </Button>
          <Button
            onClick={() => {
              onClose();
              if (!arrived) toast.success('Invitation prête : la demande s’affichera ici');
            }}
          >
            J’ai donné le code
          </Button>
        </>
      }
    >
      <ErrorBanner error={runner.error} />
      <p className="team-code" data-testid="team-code">
        {invited.code}
      </p>
      <p>
        <strong>Il ne sera plus montré.</strong> Il sert une seule fois, jusqu’au {formatDateTime(invited.invitation.expiresAt)}.
      </p>
      <ol className="team-steps">
        <li>Donnez ce code de vive voix ou par message{onServer ? '' : ', jamais dans le dossier partagé'}.</li>
        <li>
          La personne ouvre « Équipe », puis « J’ai reçu un code », et {onServer ? 'colle l’adresse du serveur' : 'choisit le dossier de l’équipe'}
          {place === null ? (
            '.'
          ) : (
            <>
              {' '}
              : <PlaceLine place={place} />
            </>
          )}
        </li>
        <li>Sa demande arrive ici, sur cet ordinateur seulement. Vous comparez les mots affichés, puis vous acceptez.</li>
      </ol>
    </Modal>
  );
}

export function InviteDialog({ team, place, member, onClose }: { team: TeamActiveView; place: TeamExchangeView['place']; member: TeamMemberView | null; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  const list = useQuery(() => call('people.list', undefined), []);
  usePeopleChanged(list.reload);
  const [name, setName] = useState('');
  const [admin, setAdmin] = useState(false);
  const [invited, setInvited] = useState<Invited | null>(null);
  useLockGuard(name !== '' && invited === null, 'copy');
  if (invited) return <CodeStep invited={invited} arrived={team.requests.some((r) => r.name === invited.invitation.name)} place={place} onClose={onClose} />;
  // Lecture locale, très courte : la fenêtre s'ouvre avec sa liste, et le premier champ garde le focus.
  if (member === null && list.data === undefined && !list.failed) return null;

  const taken = new Set(team.members.flatMap((m) => (m.personId === null ? [] : [m.personId])));
  const choices = list.data ? list.data.people.filter((p) => !p.me && !taken.has(p.id)).map((p) => ({ name: p.name, aliases: p.aliases.map((a) => a.name) })) : null;
  const ready = member !== null || name.trim() !== '';
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const done = await runner.run(async () => {
      if (member) return call('team.invite', { who: { kind: 'member', memberId: member.id } });
      // Relue maintenant : la fiche vient peut-être d'être ajoutée depuis le champ.
      const { people } = await call('people.list', undefined);
      return call('team.invite', { who: { kind: 'new', name: name.trim(), personId: people.find((p) => p.name === name.trim())?.id ?? null, admin } });
    });
    if (done) setInvited(done);
  };
  return (
    <Modal
      title={member ? `Ajouter un ordinateur pour ${member.name}` : 'Inviter une personne'}
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <Button variant="primary" type="submit" form={id} disabled={!ready || runner.busy}>
            Obtenir le code
          </Button>
          <Button disabled={runner.busy} onClick={onClose}>
            Annuler
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)}>
        <ErrorBanner error={runner.error ?? list.error} />
        {member ? (
          <p>{member.me ? 'Votre autre ordinateur recevra' : 'Cet ordinateur recevra'} les mêmes projets, avec les mêmes accès.</p>
        ) : (
          <>
            <FormField label="Personne" htmlFor={`${id}-person`} required>
              <PersonInput id={`${id}-person`} value={name} onChange={setName} choices={choices} />
            </FormField>
            <label className="team-check">
              <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} />
              <span>
                Administrateur de l’équipe
                <span className="hint team-check-hint">Peut inviter, retirer une personne et changer les profils.</span>
              </span>
            </label>
            <p className="muted small">Cette personne ne verra aucun projet avant que vous lui en ouvriez un. Dès son entrée, vous pourrez en ouvrir plusieurs en une fois.</p>
          </>
        )}
      </form>
    </Modal>
  );
}
