/** Avant d'être dans une équipe : en créer une, en rejoindre une, y revenir avec une feuille de secours (D-547), ou attendre la réponse d'un administrateur. */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { TeamOverview, TeamRemovedView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { DropCopyButton } from '../../components/ClosedCopy';
import { askConfirm } from '../../components/confirm-dialog';
import { useLockGuard } from '../../components/leave-guard';
import { emptyRecoveryWords, recoveryWordsComplete, RecoveryWordsInput, unknownWordsOf } from '../../components/recovery/RecoveryWordsInput';
import { Badge, Button, ConfirmClose, EmptyState, ErrorBanner, FormField, formatDateTime, Modal } from '../../components/ui';
import { ControlWord } from './ControlWord';
import { PlaceField, placeMissing, type PlaceChoice, type PlaceKind } from './PlaceField';
import { agoText, defaultDeviceLabel, knownName, waitingText } from './team-texts';
import { stay, useExchange, useTeamRunner } from './use-team';

/** La personne de cet ordinateur : sa fiche « moi », sinon le nom du profil. */
function useMyself() {
  const profile = useQuery(() => call('profile.get'), []);
  const people = useQuery(() => call('people.list', undefined), []);
  const me = people.data?.people.find((p) => p.me) ?? null;
  return { ready: profile.data !== undefined && people.data !== undefined, name: me?.name ?? knownName(profile.data?.name), personId: me?.id ?? null };
}

/** À gauche des boutons : ce qui se passe, ou ce qui manque pour continuer. */
function DialogNote({ sending, missing }: { sending: string | null; missing: PlaceKind | null }) {
  return (
    <span className="muted small team-dialog-note" role="status">
      {sending ?? (missing === null ? '' : placeMissing(missing))}
    </span>
  );
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const me = useMyself();
  const runner = useTeamRunner();
  const [name, setName] = useState('');
  const [typedMember, setMember] = useState<string | null>(null);
  const [typedDevice, setDevice] = useState<string | null>(null);
  const [place, setPlace] = useState<PlaceChoice | null>(null);
  const [kind, setKind] = useState<PlaceKind>('folder');
  const [leaving, setLeaving] = useState(false);
  const member = typedMember ?? me.name;
  const device = typedDevice ?? defaultDeviceLabel(member);
  useLockGuard(name !== '' || typedMember !== null || typedDevice !== null, 'copy');
  const named = me.ready && name.trim() !== '' && member.trim() !== '' && device.trim() !== '';
  const ready = named && place !== null;
  const close = () => (name !== '' || typedMember !== null || typedDevice !== null || place !== null ? setLeaving(true) : onClose());
  if (leaving) return <ConfirmClose message="L’équipe n’est pas encore créée. Ce que vous avez écrit sera perdu." onContinue={() => setLeaving(false)} onDiscard={onClose} />;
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
      onClose={runner.busy ? stay : close}
      footer={
        <>
          <DialogNote sending={runner.busy ? 'Création en cours. Cela peut prendre quelques secondes.' : null} missing={named && place === null ? kind : null} />
          <Button aria-disabled={runner.busy} onClick={runner.busy ? stay : close}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={id} disabled={!ready} aria-disabled={runner.busy}>
            Créer l’équipe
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
        <PlaceField purpose="create" place={place} onChange={setPlace} onKind={setKind} runner={runner} />
        <p className="muted small">Personne ne voit vos projets tant que vous ne les partagez pas.</p>
      </form>
    </Modal>
  );
}

export function JoinDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const me = useMyself();
  const runner = useTeamRunner();
  const [code, setCode] = useState('');
  const [typedDevice, setDevice] = useState<string | null>(null);
  const [place, setPlace] = useState<PlaceChoice | null>(null);
  const [kind, setKind] = useState<PlaceKind>('folder');
  const device = typedDevice ?? defaultDeviceLabel(me.name);
  // Verrouillage : le code quitte l'écran et n'est gardé nulle part (`data-typing-ignored`) ; il se recopie depuis le message reçu.
  useLockGuard(code !== '', 'save', () => {
    setCode('');
    return Promise.resolve(true);
  });
  const named = me.ready && code.trim() !== '' && device.trim() !== '';
  const ready = named && place !== null;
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
          <DialogNote sending={runner.busy ? 'Recherche de l’invitation, puis envoi. Cela peut prendre une demi-minute.' : null} missing={named && place === null ? kind : null} />
          <Button aria-disabled={runner.busy} onClick={runner.busy ? stay : onClose}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={id} disabled={!ready} aria-disabled={runner.busy}>
            Demander à entrer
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
        <PlaceField purpose="join" place={place} onChange={setPlace} onKind={setKind} runner={runner} />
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

/** Ordinateur perdu : les mots de la feuille font entrer celui-ci à sa place. */
export function UseSheetDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const me = useMyself();
  const runner = useTeamRunner();
  const [words, setWords] = useState(emptyRecoveryWords);
  const [typedDevice, setDevice] = useState<string | null>(null);
  const [place, setPlace] = useState<PlaceChoice | null>(null);
  const device = typedDevice ?? defaultDeviceLabel(me.name);
  // Verrouillage : les mots quittent l'écran et ne sont gardés nulle part ; ils se recopient depuis la feuille.
  useLockGuard(words.some((w) => w !== ''), 'save', () => {
    setWords(emptyRecoveryWords());
    return Promise.resolve(true);
  });
  const ready = me.ready && recoveryWordsComplete(words) && device.trim() !== '' && place !== null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    if (await runner.run(() => call('team.sheetUse', { passphrase: words.join(' '), deviceLabel: device.trim(), ...place }))) onClose();
  };
  return (
    <Modal
      title="Revenir avec une feuille de secours"
      wide
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <DialogNote sending={runner.busy ? 'Lecture en cours. Cela peut prendre quelques secondes.' : null} missing={null} />
          <Button aria-disabled={runner.busy} onClick={runner.busy ? stay : onClose}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={id} disabled={!ready} aria-disabled={runner.busy}>
            Se servir de la feuille
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)}>
        <p>Votre ordinateur est perdu, volé ou en panne : cette feuille fait entrer celui-ci à sa place. C’est celle de l’équipe, pas la clé de secours de l’Espace de travail.</p>
        <RecoveryWordsInput words={words} onChange={setWords} unknown={unknownWordsOf(runner.error)} disabled={runner.busy} />
        <FormField label="Nom de cet ordinateur" htmlFor={`${id}-device`} required hint="Il aide l’équipe à le reconnaître. Exemple : « Portable de Bo ».">
          <input id={`${id}-device`} value={device} maxLength={200} onChange={(e) => setDevice(e.target.value)} />
        </FormField>
        <PlaceField purpose="back" place={place} onChange={setPlace} runner={runner} />
        <ErrorBanner error={runner.error} />
      </form>
    </Modal>
  );
}

/** Les trois chemins, sous une explication courte ; aussi après un retrait. */
export function TeamStart({ removed }: { removed: TeamRemovedView | null }) {
  const [open, setOpen] = useState<'create' | 'join' | 'sheet' | null>(null);
  return (
    <>
      {removed && (
        <div className="banner banner-warning" role="status">
          <strong>
            {removed.elsewhere ? 'Cet ordinateur ne fait' : 'Vous ne faites'} plus partie de l’équipe « {removed.teamName} ».
          </strong>{' '}
          {removed.removedBy === null ? `Depuis le ${formatDateTime(removed.removedAt)}, plus rien ne s’échange.` : `Retrait fait par ${removed.removedBy} le ${formatDateTime(removed.removedAt)}. Plus rien ne s’échange.`}{' '}
          Les projets déjà reçus restent ici, avec ce que vous y avez écrit.
          {removed.elsewhere && !removed.toSettle && ' Vous y êtes toujours avec un autre ordinateur : lui peut donner un code pour faire revenir celui-ci.'}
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
            <Button variant="ghost" onClick={() => setOpen('sheet')}>
              J’ai une feuille de secours…
            </Button>
          </div>
        }
      >
        <p>Chacun garde Project OS sur son ordinateur. Un dossier partagé suffit pour échanger ; un petit serveur est aussi possible.</p>
        <p>Vous choisissez les projets à partager, et ce que chaque personne peut y faire.</p>
      </EmptyState>
      {open === 'create' && <CreateDialog onClose={() => setOpen(null)} />}
      {open === 'join' && <JoinDialog onClose={() => setOpen(null)} />}
      {open === 'sheet' && <UseSheetDialog onClose={() => setOpen(null)} />}
    </>
  );
}

/** Pas encore d'équipe : l'état des échanges se lit quand même. */
const JOINING = { id: 'joining' };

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
  const exchange = useExchange(JOINING);
  /** Rien n'est encore parti : la place ne répond pas. */
  const stuck = joining.controlWord === null && exchange.data?.problem?.kind === 'unreachable' ? exchange.data.place?.kind ?? 'folder' : null;
  const title = useRef<HTMLHeadingElement>(null);
  // La fenêtre qui a fait la demande vient de se fermer : le clavier reprend ici.
  useEffect(() => title.current?.focus(), []);
  return (
    <section className="card team-joining" data-testid="team-joining">
      <ErrorBanner error={runner.error} />
      <p className="sr-only" role="status">
        {refused ? 'Demande refusée' : joining.controlWord === null ? '' : 'Mots à comparer reçus'}
      </p>
      {refused ? (
        <>
          <h2 ref={title} tabIndex={-1}>
            Vous n’êtes pas dans {team}
          </h2>
          <p>{joining.refused}</p>
        </>
      ) : (
        <>
          <h2 ref={title} tabIndex={-1}>
            {joining.controlWord !== null ? 'Comparez ces mots avec la personne qui vous a invité' : stuck ? 'Demande pas encore partie' : 'Demande envoyée'}
          </h2>
          {stuck ? (
            <p>{stuck === 'server' ? 'Le serveur de l’équipe ne répond pas.' : 'Le dossier de l’équipe ne répond pas.'} Votre demande partira dès qu’il reviendra. Vous n’avez rien à refaire.</p>
          ) : joining.controlWord === null ? (
            <>
              <p>{waitingText(joining)}</p>
              {joining.waitingFor && <p>Trois mots s’afficheront ensuite ici. Vous les comparerez de vive voix.</p>}
            </>
          ) : (
            <>
              <ControlWord word={joining.controlWord} />
              <p>Lisez-les au téléphone à la personne qui vous a invité. S’ils sont les mêmes, attendez : elle vous fait entrer, et cette page change toute seule. S’ils sont différents, renoncez.</p>
            </>
          )}
        </>
      )}
      {!refused && joining.memberName && <p>Dans l’équipe, votre nom sera « {joining.memberName} ». S’il ne convient pas, dites-le avant d’entrer.</p>}
      <p className="muted small">
        Demande faite {agoText(joining.askedAt)}, pour « {joining.deviceLabel} ».
      </p>
      <Button disabled={runner.busy} onClick={() => void giveUp()}>
        {refused ? 'Recommencer' : 'Renoncer…'}
      </Button>
    </section>
  );
}
