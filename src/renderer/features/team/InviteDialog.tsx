/** Inviter une personne, ou ajouter un ordinateur à un membre : le choix, puis le code, montré une seule fois. */
import { useEffect, useId, useState, type FormEvent } from 'react';
import type { TeamActiveView, TeamExchangeView, TeamMemberView, TeamResults } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm, refuseOpenConfirms } from '../../components/confirm-dialog';
import { useLockGuard } from '../../components/leave-guard';
import { addPerson, aliasChoice, closeChoice, usePeopleChanged, type PersonChoice } from '../../components/people-context';
import { PersonInput } from '../../components/PersonInput';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, FormField, formatDateTime, Modal } from '../../components/ui';
import { PlaceLine } from './PlaceLine';
import { stay, useTeamRunner } from './use-team';

type Invited = TeamResults['team.invite'];

const IN_TEAM = 'déjà dans l’équipe';
const IN_TEAM_HELP = 'Cette personne est déjà dans l’équipe. Pour lui ajouter un ordinateur, cliquez sur « … » à droite de son nom.';

/** `mine` : un second ordinateur pour soi ; personne d'autre n'est en cause. */
function CodeStep({ invited, place, mine, asked, onClose }: { invited: Invited; place: TeamExchangeView['place']; mine: boolean; asked: boolean; onClose: () => void }) {
  const onServer = place?.kind === 'server';
  const toast = useToast();
  const runner = useTeamRunner();
  const copy = () =>
    runner.run(
      () => call('shell.copySecret', { secret: invited.code }),
      ({ clearAfterSeconds }) => `Code copié. Collez-le ${clearAfterSeconds === 60 ? 'dans la minute' : `dans les ${clearAfterSeconds} secondes`} : il sera ensuite effacé.`,
    );
  // Le code a servi : la demande est sur la page, derrière cette fenêtre. La question « Avez-vous donné ce code ? » n'a plus d'objet.
  useEffect(() => {
    if (!asked) return undefined;
    // Hors du rendu en cours : la question ouverte se ferme aussi.
    const timer = window.setTimeout(() => {
      refuseOpenConfirms();
      onClose();
    });
    return () => window.clearTimeout(timer);
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps -- une seule fois, à l'arrivée de la demande
  /** Échap, la croix ou un clic à côté : le code serait perdu sans avoir servi. */
  const leave = async () => {
    const ok = await askConfirm({ title: mine ? 'Avez-vous noté ce code ?' : 'Avez-vous donné ce code ?', message: 'Il ne sera plus montré. Sans lui, il faudra annuler l’invitation et en faire une autre.', confirmLabel: 'Oui, fermer', cancelLabel: 'Revoir le code' });
    if (ok) onClose();
  };
  return (
    <Modal
      title={mine ? 'Code pour votre autre ordinateur' : `Code pour ${invited.invitation.name}`}
      onClose={() => void leave()}
      footer={
        <>
          <Button
            onClick={() => {
              onClose();
              if (!asked) toast.success('Invitation prête : la demande s’affichera ici');
            }}
          >
            {mine ? 'J’ai noté le code' : 'J’ai donné le code'}
          </Button>
          <Button variant="primary" onClick={() => void copy()} data-autofocus>
            Copier le code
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
        <li>{mine ? 'Gardez cette fenêtre ouverte, ou copiez le code.' : `Donnez ce code de vive voix ou par message${onServer ? '' : ', jamais dans le dossier partagé'}.`}</li>
        <li>
          {mine ? 'Sur votre autre ordinateur, ouvrez « Équipe », puis « J’ai reçu un code », et ' : 'La personne ouvre « Équipe », puis « J’ai reçu un code », et '}
          {mine ? (onServer ? 'collez l’adresse du serveur' : 'choisissez le dossier de l’équipe') : onServer ? 'colle l’adresse du serveur' : 'choisit le dossier de l’équipe'}
          {place === null ? (
            '.'
          ) : (
            <>
              {' '}
              : <PlaceLine place={place} />
            </>
          )}
        </li>
        <li>{mine ? 'Votre demande arrive ici. Comparez les mots des deux écrans, puis cliquez sur « Faire entrer ».' : 'Sa demande arrive ici, sur cet ordinateur seulement. Appelez cette personne, comparez les mots affichés, puis cliquez sur « Faire entrer ».'}</li>
      </ol>
    </Modal>
  );
}

export function InviteDialog({ team, place, member, onClose }: { team: TeamActiveView; place: TeamExchangeView['place']; member: TeamMemberView | null; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  const toast = useToast();
  const list = useQuery(() => call('people.list', undefined), []);
  usePeopleChanged(list.reload);
  const [name, setName] = useState('');
  /** Nom tapé dans « Ajouter une personne… », pas encore inscrit : « Obtenir le code » l'inscrit. */
  const [typing, setTyping] = useState<string | null>(null);
  const [admin, setAdmin] = useState(false);
  const [invited, setInvited] = useState<Invited | null>(null);
  useLockGuard((name !== '' || (typing ?? '') !== '') && invited === null, 'copy');
  if (invited) return <CodeStep invited={invited} place={place} mine={member?.me === true} asked={team.requests.some((r) => r.id === invited.invitation.id)} onClose={onClose} />;
  // Lecture locale, très courte : la fenêtre s'ouvre avec sa liste, et le premier champ garde le focus.
  if (member === null && list.data === undefined && !list.failed) return null;

  const taken = new Set(team.members.flatMap((m) => (m.personId === null ? [] : [m.personId])));
  // Les membres restent dans la liste, sans pouvoir être choisis : un nom presque pareil tapé à la main les retrouve.
  const all = (list.data?.people ?? []).map((p): PersonChoice => ({ name: p.name, aliases: p.aliases.map((a) => a.name), ...(p.profile ? { off: 'profil à pourvoir' } : {}), ...(p.me || taken.has(p.id) ? { off: IN_TEAM } : {}) }));
  const choices = list.data ? [...all.filter((c) => !c.off), ...all.filter((c) => c.off)] : null;
  const wanted = (typing ?? name).trim();
  const inTeam = all.some((c) => c.off && c.name === wanted);
  const near = typing === null || !choices ? null : (closeChoice(wanted, choices) ?? aliasChoice(wanted, choices));
  const asking = member === null && wanted !== '' && team.requests.some((r) => r.forMemberId === null && r.name === wanted);
  const ready = member !== null || (wanted !== '' && !inTeam && !asking && near === null);
  const waiting = team.invitations.filter((i) => (member ? i.forMemberId === member.id : i.forMemberId === null && i.name === wanted));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    if (waiting.length > 0) {
      const again = await askConfirm({
        title: 'Faire un nouveau code ?',
        message: member?.me ? 'Un code attend déjà pour votre autre ordinateur. Il ne servira plus.' : `Une invitation attend déjà ${member?.name ?? wanted}. L’ancien code ne servira plus.`,
        confirmLabel: 'Faire un nouveau code',
        cancelLabel: 'Garder l’ancien',
        danger: false,
      });
      if (!again) return;
    }
    const done = await runner.run(async () => {
      if (typing !== null && !all.some((c) => c.name === wanted)) await addPerson(wanted);
      // Relue maintenant : la fiche vient peut-être d'être ajoutée depuis le champ.
      const people = member ? [] : (await call('people.list', undefined)).people;
      const made = await call('team.invite', { who: member ? { kind: 'member', memberId: member.id } : { kind: 'new', name: wanted, personId: people.find((p) => p.name === wanted)?.id ?? null, admin } });
      // Après le nouveau code : un refus ne laisse jamais sans code valable.
      for (const i of waiting) await call('team.cancelInvitation', { invitationId: i.id }).catch(() => undefined);
      // Relu : un code qui vient de servir n'est plus à annuler.
      const now = await call('team.overview', undefined).catch(() => null);
      if (now?.kind === 'active' && now.invitations.some((i) => waiting.some((w) => w.id === i.id))) {
        toast.error('L’ancien code sert encore', ['Annulez l’ancienne invitation dans la liste des membres.']);
      }
      return made;
    });
    if (done) setInvited(done);
  };
  return (
    <Modal
      title={member ? `Ajouter un ordinateur pour ${member.name}` : 'Inviter une personne'}
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <Button disabled={runner.busy} onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={id} disabled={!ready || runner.busy} data-autofocus={member ? true : undefined}>
            Obtenir le code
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
            <FormField label="Personne" htmlFor={`${id}-person`} required error={inTeam ? IN_TEAM_HELP : asking ? 'Cette personne demande déjà à entrer : répondez à sa demande, en haut de la page.' : undefined}>
              <PersonInput id={`${id}-person`} value={name} onChange={setName} onTyping={setTyping} startsAdding={choices?.every((c) => c.off) === true} emptyLabel="Choisir une personne" choices={choices} />
            </FormField>
            <label className="team-check">
              <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} />
              <span>
                Administrateur de l’équipe
                <span className="hint team-check-hint">Peut inviter, retirer une personne et changer les profils. Partage les demandes et les arbitrages du portefeuille.</span>
              </span>
            </label>
            <p className="muted small">{team.projects.length > 0 ? 'Cette personne ne verra aucun projet avant que vous lui en ouvriez un. Dès son entrée, vous pourrez en ouvrir plusieurs en une fois.' : 'Cette personne ne verra aucun projet : aucun n’est encore partagé avec l’équipe. Partagez-en un, puis ouvrez-le-lui.'}</p>
          </>
        )}
      </form>
    </Modal>
  );
}
