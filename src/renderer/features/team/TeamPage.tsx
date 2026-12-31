/** Rubrique « Équipe » (D-536) : l'état des échanges d'abord, les demandes à répondre, puis les personnes, les projets et les profils. */
import { useContext, useEffect, useId, useRef, useState } from 'react';
import type { TeamActiveView, TeamExchangeView, TeamOverview } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { OtherActions } from '../../components/OtherActions';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal, Spinner, Tabs } from '../../components/ui';
import { NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import { AlonePart } from './AlonePart';
import { ConflictsPart } from './ConflictsPart';
import { DifferencePart } from './DifferencePart';
import { DisputesPart } from './DisputesPart';
import { ExchangeLine, moveLabel } from './ExchangeLine';
import { HealthPart } from './HealthPart';
import { heldNote } from './leave-texts';
import { MembersPart } from './MembersPart';
import { PlaceField, type PlaceChoice } from './PlaceField';
import { PlaceLine } from './PlaceLine';
import { ProfilesPart } from './ProfilesPart';
import { ProjectsPart } from './ProjectsPart';
import { RelinkPart } from './RelinkPart';
import { RenameDialog } from './RenameDialog';
import { RequestsPart } from './RequestsPart';
import { ReturnsPart, TeamRescue } from './RescuePart';
import { REVIEW_ANCHOR, reviewTabLabel } from './review/review-texts';
import { ReviewPart } from './review/ReviewPart';
import { useReview } from './review/use-review';
import { TeamJoining, TeamStart } from './TeamStart';
import { carriedNote, isBigPlace, placeSizeText, quoted, restartQuestion, TEAM_SECTION_KEY, TEAM_SECTION_LABEL } from './team-texts';
import { useExchange, useTeam, stay, useTeamRunner } from './use-team';

const PARTS = [
  { key: 'members', label: 'Membres' },
  { key: 'projects', label: 'Projets partagés' },
  { key: 'profiles', label: 'Profils' },
] as const;
type PartKey = (typeof PARTS)[number]['key'] | 'review';

type Place = TeamExchangeView['place'];

function MoveDialog({ now, onClose }: { now: Place; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  const [place, setPlace] = useState<PlaceChoice | null>(null);
  /** Changement fait, mais tout n'a pas suivi : à lire avant de fermer. */
  const [note, setNote] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const move = async () => {
    if (place === null) return;
    if ('restart' in place && !(await askConfirm(restartQuestion(now?.kind === 'folder' && now.folderPath === place.folderPath)))) return;
    setMoving(true);
    const moved = await runner.run(() => call('team.movePlace', place), 'Endroit des échanges changé');
    setMoving(false);
    if (!moved) return;
    const incomplete = carriedNote(moved.carried);
    if (incomplete === null) onClose();
    else setNote(incomplete);
  };
  if (note !== null)
    return (
      // Une autre fenêtre pour React : elle prend le focus et se lit à voix haute.
      <Modal
        key="note"
        title="Tout n’a pas suivi"
        onClose={onClose}
        footer={
          <Button variant="primary" onClick={onClose} data-autofocus>
            J’ai compris
          </Button>
        }
      >
        <p>{note}</p>
      </Modal>
    );
  return (
    <Modal
      title="Échanger à un autre endroit"
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <Button disabled={runner.busy} onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" disabled={place === null || runner.busy} onClick={() => void move()}>
            Échanger à cet endroit
          </Button>
        </>
      }
    >
      <ErrorBanner error={runner.error} />
      <p>Chaque personne refait ce choix sur chacun de ses ordinateurs. D’ici là, les personnes restées à l’ancien endroit ne reçoivent rien des autres.</p>
      <form
        id={id}
        onSubmit={(e) => {
          e.preventDefault();
          if (!runner.busy) void move();
        }}
      >
        <PlaceField purpose="move" now={now?.kind ?? 'folder'} place={place} onChange={setPlace} runner={runner} />
      </form>
      <p className="muted small" role="status">
        {moving ? 'Changement en cours. S’il y a beaucoup à reprendre, il peut durer plusieurs minutes.' : ''}
      </p>
    </Modal>
  );
}

const PLACE_LABELS = { folder: 'Dossier partagé de l’équipe', server: 'Serveur de l’équipe' } as const;
const PLACE_NOTES = { folder: 'Personne d’autre que l’équipe ne peut lire ce qui y passe. Ne changez pas son contenu à la main.', server: 'Personne d’autre que l’équipe ne peut lire ce qui y passe, pas même le serveur.' } as const;

/** Pannes où la réponse est souvent d'indiquer un autre endroit : le geste se montre. */
const ELSEWHERE_KINDS: readonly (string | undefined)[] = ['unreachable', 'otherTeam', 'other'];

/** `isOffered` : la première ligne de la page propose déjà ce geste, il n'est pas répété ici. */
function PlacePart({ exchange, isOffered, onMove }: { exchange: TeamExchangeView; isOffered: boolean; onMove: () => void }) {
  const { place, problem } = exchange;
  const size = placeSizeText(exchange);
  return (
    <OtherActions label={place === null ? 'Endroit des échanges' : PLACE_LABELS[place.kind]} openWhen={isBigPlace(exchange) || (!isOffered && (place === null || ELSEWHERE_KINDS.includes(problem?.kind)))}>
      {place === null ? (
        <p>Cet ordinateur ne sait pas où l’équipe échange. Indiquez le dossier partagé ou le serveur.</p>
      ) : (
        <>
          <PlaceLine place={place} />
          <p className="muted small">{PLACE_NOTES[place.kind]}</p>
          {size !== null && <p className={isBigPlace(exchange) ? 'banner banner-warning' : 'muted small'}>{size}</p>}
        </>
      )}
      {!isOffered && <Button onClick={onMove}>{place === null ? 'Indiquer l’endroit…' : 'Changer d’endroit…'}</Button>}
    </OtherActions>
  );
}

function ActiveTeam({ team }: { team: TeamActiveView }) {
  const nav = useContext(NavigationContext);
  const [part, setPart] = useState<PartKey>(nav && sectionAnchorOf(nav.route, TEAM_SECTION_KEY) === REVIEW_ANCHOR ? 'review' : 'members');
  const review = useReview();
  const exchange = useExchange(team);
  const [moving, setMoving] = useState(false);
  const move = () => setMoving(true);
  const place = exchange.data?.place ?? null;
  const toCheck = review.data?.total ?? 0;
  const linked = team.relink === null;
  // Tant que cet ordinateur n'est pas relié, aucun geste d'équipe ne passerait : la page montre, sans rien proposer d'autre que de le relier.
  const shown = linked ? team : { ...team, admin: false };
  return (
    <>
      {linked ? (
        <>
          <ExchangeLine exchange={exchange} held={heldNote(team)} onMove={move} />
          <AlonePart team={team} place={place} />
          <DifferencePart exchange={exchange.data} />
          <DisputesPart team={team} />
          <ConflictsPart team={team} />
          <RequestsPart team={team} />
          <ReturnsPart team={team} />
        </>
      ) : (
        <RelinkPart team={team} toCheck={toCheck} />
      )}
      <Tabs tabs={[...PARTS, { key: 'review', label: reviewTabLabel(review.data) }]} active={part} onChange={setPart} label="Équipe" panelClassName="tab-panel team-part">
        {part === 'members' && <MembersPart team={shown} place={place} toCheck={toCheck} />}
        {part === 'projects' && <ProjectsPart team={shown} />}
        {part === 'profiles' && <ProfilesPart team={shown} />}
        {part === 'review' && <ReviewPart review={review} />}
      </Tabs>
      {linked && team.admin && <HealthPart team={team} />}
      {linked && exchange.data && <PlacePart exchange={exchange.data} isOffered={moveLabel(exchange.data) !== null} onMove={move} />}
      {moving && <MoveDialog now={place} onClose={() => setMoving(false)} />}
    </>
  );
}

export function TeamPage() {
  const q = useTeam();
  const team = q.data;
  const { error } = q;
  const heading = useRef<HTMLHeadingElement>(null);
  const [moving, setMoving] = useState(false);
  const toast = useToast();
  const before = useRef<TeamOverview['kind'] | null>(null);
  const kind = team?.kind ?? null;
  const teamName = team?.kind === 'active' ? team.name : null;
  // L'écran d'avant disparaît avec le bouton qui avait le clavier : il reprend au titre.
  useEffect(() => {
    if (kind === null) return;
    const from = before.current;
    before.current = kind;
    if (from === null || from === kind || kind !== 'active') return;
    heading.current?.focus();
    if (from === 'joining' || from === 'rescue') toast.success(`Vous êtes dans l’équipe « ${teamName} ». Les projets qu’on vous ouvre arriveront dans « Projets ».`);
  }, [kind, teamName, toast]);
  const [renaming, setRenaming] = useState(false);
  return (
    <div className="page team-page">
      <header className="page-header">
        <h1 ref={heading} tabIndex={-1}>
          {team?.kind === 'active' ? `${TEAM_SECTION_LABEL} ${quoted(team.name)}` : TEAM_SECTION_LABEL}
        </h1>
        {team?.kind === 'active' && team.admin && (
          <Button size="sm" variant="ghost" onClick={() => setRenaming(true)}>
            Renommer l’équipe…
          </Button>
        )}
      </header>
      <ErrorBanner error={error} />
      {!team && !error && <Spinner />}
      {team?.kind === 'none' && <TeamStart removed={null} />}
      {team?.kind === 'removed' && <TeamStart removed={team} />}
      {team?.kind === 'joining' && <TeamJoining joining={team} />}
      {team?.kind === 'rescue' && (
        <>
          <TeamRescue rescue={team} onMove={() => setMoving(true)} />
          {moving && <MoveDialog now={null} onClose={() => setMoving(false)} />}
        </>
      )}
      {team?.kind === 'active' && <ActiveTeam key={team.id} team={team} />}
      {renaming && team?.kind === 'active' && <RenameDialog team={team} target={{ kind: 'team' }} onClose={() => setRenaming(false)} />}
    </div>
  );
}
