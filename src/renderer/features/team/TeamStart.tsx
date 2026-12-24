/** Avant d'être dans une équipe : en créer une, en rejoindre une, ou attendre la réponse d'un administrateur. */
import { useId, useState, type FormEvent } from 'react';
import type { TeamOverview, TeamRemovedView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { DropCopyButton } from '../../components/ClosedCopy';
import { askConfirm } from '../../components/confirm-dialog';
import { useLockGuard } from '../../components/leave-guard';
import { Badge, Button, EmptyState, ErrorBanner, FormField, formatDateTime, Modal } from '../../components/ui';
import { ControlWord } from './ControlWord';
import { PlaceField, type PlaceChoice } from './PlaceField';
import { agoText, defaultDeviceLabel, knownName } from './team-texts';
import { stay, useTeamRunner } from './use-team';

/** La personne de cet ordinateur : sa fiche « moi », sinon le nom du profil. */
function useMyself() {
  const profile = useQuery(() => call('profile.get'), []);
  const people = useQuery(() => call('people.list', undefined), []);
  const me = people.data?.people.find((p) => p.me) ?? null;
  return { ready: profile.data !== undefined && people.data !== undefined, name: me?.name ?? knownName(profile.data?.name), personId: me?.id ?? null };
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const me = useMyself();
  const runner = useTeamRunner();
  const [name, setName] = useState('');
  const [typedMember, setMember] = useState<string | null>(null);
  const [typedDevice, setDevice] = useState<string | null>(null);
  const [place, setPlace] = useState<PlaceChoice | null>(null);
  const member = typedMember ?? me.name;
  const device = typedDevice ?? defaultDeviceLabel(member);
  useLockGuard(name !== '' || typedMember !== null || typedDevice !== null, 'copy');
  const ready = me.ready && name.trim() !== '' && member.trim() !== '' && device.trim() !== '' && place !== null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    // La fiche « moi » n'est liée que si son nom est gardé tel quel.
    const personId = member.trim() === me.name.trim() ? me.personId : null;
    if (await runner.run(() => call('team.create', { name: name.trim(), memberName: member.trim(), personId, deviceLabel: device.trim(), ...place }), 'Équipe créée')) onClose();
  };
  return (
    <Modal
      title="Créer une équipe"
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <Button variant="primary" type="submit" form={id} disabled={!ready || runner.busy}>
            Créer l’équipe
          </Button>
          <Button disabled={runner.busy} onClick={onClose}>
            Annuler
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)}>
        <ErrorBanner error={runner.error} />
        <FormField label="Nom de l’équipe" htmlFor={`${id}-name`} required>
          <input id={`${id}-name`} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} data-autofocus />
        </FormField>
        <FormField label="Votre nom dans l’équipe" htmlFor={`${id}-member`} required>
          <input id={`${id}-member`} value={member} maxLength={200} onChange={(e) => setMember(e.target.value)} />
        </FormField>
        <FormField label="Nom de cet ordinateur" htmlFor={`${id}-device`} required hint="Il aide l’équipe à le reconnaître. Exemple : Ordinateur de Camille.">
          <input id={`${id}-device`} value={device} maxLength={200} onChange={(e) => setDevice(e.target.value)} />
        </FormField>
        <PlaceField purpose="create" place={place} onChange={setPlace} runner={runner} />
        <p className="muted small">Personne ne voit vos projets tant que vous ne les partagez pas.</p>
      </form>
    </Modal>
  );
}

function JoinDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const me = useMyself();
  const runner = useTeamRunner();
  const [code, setCode] = useState('');
  const [typedDevice, setDevice] = useState<string | null>(null);
  const [place, setPlace] = useState<PlaceChoice | null>(null);
  const device = typedDevice ?? defaultDeviceLabel(me.name);
  // Verrouillage : le code quitte l'écran et n'est gardé nulle part (`data-typing-ignored`) ; il se recopie depuis le message reçu.
  useLockGuard(code !== '', 'save', () => {
    setCode('');
    return Promise.resolve(true);
  });
  const ready = me.ready && code.trim() !== '' && device.trim() !== '' && place !== null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    if (await runner.run(() => call('team.join', { code: code.trim(), deviceLabel: device.trim(), ...place }), 'Demande envoyée')) onClose();
  };
  return (
    <Modal
      title="Rejoindre une équipe"
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <Button variant="primary" type="submit" form={id} disabled={!ready || runner.busy}>
            Demander à entrer
          </Button>
          <Button disabled={runner.busy} onClick={onClose}>
            Annuler
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)}>
        <ErrorBanner error={runner.error} />
        <FormField label="Code reçu" htmlFor={`${id}-code`} required hint="Il vient d’un administrateur, ou de votre autre ordinateur. Il ne sert qu’une fois.">
          <input id={`${id}-code`} data-typing-ignored value={code} maxLength={200} autoComplete="off" spellCheck={false} onChange={(e) => setCode(e.target.value)} data-autofocus />
        </FormField>
        <FormField label="Nom de cet ordinateur" htmlFor={`${id}-device`} required hint="Il aide l’équipe à le reconnaître. Exemple : Ordinateur de Camille.">
          <input id={`${id}-device`} value={device} maxLength={200} onChange={(e) => setDevice(e.target.value)} />
        </FormField>
        <PlaceField purpose="join" place={place} onChange={setPlace} runner={runner} />
      </form>
    </Modal>
  );
}

/** Ce que deviennent ici les projets de l'équipe, une fois sorti. */
function ProjectsLeft({ removed }: { removed: TeamRemovedView }) {
  const runner = useTeamRunner();
  if (removed.projects.length === 0) return null;
  return (
    <section className="card" data-testid="team-projects-left">
      <h2>Projets de l’équipe sur cet ordinateur</h2>
      {removed.projects.some((p) => p.free) && <p className="muted">Les projets dont vous étiez responsable sont de nouveau à vous seul. Ce que vous y changez reste ici.</p>}
      {removed.elsewhere && <p className="muted">Vous êtes encore dans l’équipe par un autre ordinateur : vos projets s’y modifient, et se consultent seulement ici.</p>}
      <ErrorBanner error={runner.error} />
      <ul className="plain-list">
        {removed.projects.map((p) => (
          <li key={p.id} className="team-row" data-project={p.name}>
            <div className="team-row-main">
              <span className="team-row-title">{p.name}</span>
            </div>
            <Badge>{p.free ? 'À vous seul' : 'Consultation seule'}</Badge>
            {p.removable && <DropCopyButton project={p} runner={runner} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Les deux chemins, sous une explication courte ; aussi après un retrait. */
export function TeamStart({ removed }: { removed: TeamRemovedView | null }) {
  const [open, setOpen] = useState<'create' | 'join' | null>(null);
  return (
    <>
      {removed && (
        <div className="banner banner-warning" role="status">
          <strong>
            {removed.elsewhere ? 'Cet ordinateur ne fait' : 'Vous ne faites'} plus partie de l’équipe « {removed.teamName} ».
          </strong>{' '}
          Depuis le {formatDateTime(removed.removedAt)}, plus rien ne s’échange. Les projets déjà reçus restent ici.
          {removed.toSettle && ' Deux de vos ordinateurs se sont retirés l’un l’autre. Dites à un administrateur lequel est perdu, et attendez sa réponse avant de recommencer ici.'}
        </div>
      )}
      {removed && <ProjectsLeft removed={removed} />}
      <EmptyState
        title="Travaillez à plusieurs sur vos projets"
        action={
          <div className="team-start-actions">
            <Button variant="primary" onClick={() => setOpen('create')}>
              Créer une équipe…
            </Button>
            <Button onClick={() => setOpen('join')}>J’ai reçu un code…</Button>
          </div>
        }
      >
        <p>Chacun garde Project OS sur son ordinateur. Un dossier partagé suffit pour échanger ; un petit serveur est aussi possible.</p>
        <p>Vous choisissez les projets à partager, et ce que chaque personne peut y faire.</p>
      </EmptyState>
      {open === 'create' && <CreateDialog onClose={() => setOpen(null)} />}
      {open === 'join' && <JoinDialog onClose={() => setOpen(null)} />}
    </>
  );
}

export function TeamJoining({ joining }: { joining: Extract<TeamOverview, { kind: 'joining' }> }) {
  const runner = useTeamRunner();
  const refused = joining.refused !== null;
  const giveUp = async () => {
    const sure =
      refused ||
      (await askConfirm({
        title: 'Renoncer à cette demande ?',
        message: 'Le code ne pourra plus servir. Il en faudra un nouveau pour entrer dans l’équipe.',
        confirmLabel: 'Renoncer',
        cancelLabel: 'Continuer d’attendre',
      }));
    if (sure) await runner.run(() => call('team.cancelJoin'));
  };
  const team = joining.teamName === null ? 'l’équipe' : `l’équipe « ${joining.teamName} »`;
  return (
    <section className="card team-joining" data-testid="team-joining">
      <ErrorBanner error={runner.error} />
      <p className="sr-only" role="status">
        {refused ? 'Demande refusée' : joining.controlWord === null ? '' : 'Mots à comparer reçus'}
      </p>
      {refused ? (
        <>
          <h2>Vous n’êtes pas entré dans {team}</h2>
          <p>{joining.refused}</p>
        </>
      ) : (
        <>
          <h2>{joining.controlWord === null ? 'Demande envoyée' : 'Comparez ces mots avec la personne qui vous a invité'}</h2>
          {joining.controlWord === null ? (
            <p>La réponse pour {team} s’affichera ici. Project OS doit être ouvert chez la personne qui vous a invité, sur l’ordinateur où elle a créé le code.</p>
          ) : (
            <>
              <ControlWord word={joining.controlWord} />
              <p>La personne qui vous a invité doit voir les mêmes mots. Comparez-les vous-même, de vive voix. S’ils sont différents, renoncez.</p>
            </>
          )}
        </>
      )}
      <p className="muted small">
        Demande faite {agoText(joining.askedAt)}, pour « {joining.deviceLabel} ».
      </p>
      <Button disabled={runner.busy} onClick={() => void giveUp()}>
        {refused ? 'Recommencer' : 'Renoncer…'}
      </Button>
    </section>
  );
}
