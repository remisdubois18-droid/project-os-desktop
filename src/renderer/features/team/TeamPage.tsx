/** Rubrique « Équipe » (D-536) : l'état des échanges d'abord, les demandes à répondre, puis les personnes, les projets et les profils. */
import { useContext, useState } from 'react';
import type { TeamActiveView, TeamExchangeView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { OtherActions } from '../../components/OtherActions';
import { Button, ErrorBanner, Modal, Spinner, Tabs } from '../../components/ui';
import { NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import { ConflictsPart } from './ConflictsPart';
import { ExchangeLine } from './ExchangeLine';
import { heldNote } from './leave-texts';
import { MembersPart } from './MembersPart';
import { PlaceField, type PlaceChoice } from './PlaceField';
import { PlaceLine } from './PlaceLine';
import { ProfilesPart } from './ProfilesPart';
import { ProjectsPart } from './ProjectsPart';
import { RequestsPart } from './RequestsPart';
import { REVIEW_ANCHOR, reviewTabLabel } from './review/review-texts';
import { ReviewPart } from './review/ReviewPart';
import { useReview } from './review/use-review';
import { TeamJoining, TeamStart } from './TeamStart';
import { carriedNote, isBigPlace, placeSizeText, quoted, TEAM_SECTION_KEY, TEAM_SECTION_LABEL } from './team-texts';
import { useExchange, useTeam, stay, useTeamRunner } from './use-team';

const PARTS = [
  { key: 'members', label: 'Membres' },
  { key: 'projects', label: 'Projets partagés' },
  { key: 'profiles', label: 'Profils' },
] as const;
type PartKey = (typeof PARTS)[number]['key'] | 'review';

type Place = TeamExchangeView['place'];

function MoveDialog({ now, onClose }: { now: Place; onClose: () => void }) {
  const runner = useTeamRunner();
  const [place, setPlace] = useState<PlaceChoice | null>(null);
  /** Changement fait, mais tout n'a pas suivi : à lire avant de fermer. */
  const [note, setNote] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const move = async () => {
    if (place === null) return;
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
      <PlaceField purpose="move" now={now?.kind ?? 'folder'} place={place} onChange={setPlace} runner={runner} />
      <p className="muted small" role="status">
        {moving ? 'Changement en cours. S’il y a beaucoup à reprendre, il peut durer plusieurs minutes.' : ''}
      </p>
    </Modal>
  );
}

const PLACE_LABELS = { folder: 'Dossier partagé de l’équipe', server: 'Serveur de l’équipe' } as const;
const PLACE_NOTES = { folder: 'Personne d’autre que l’équipe ne peut lire ce qui y passe. Ne changez pas son contenu à la main.', server: 'Personne d’autre que l’équipe ne peut lire ce qui y passe, pas même le serveur.' } as const;

function PlacePart({ exchange }: { exchange: TeamExchangeView }) {
  const { place } = exchange;
  const size = placeSizeText(exchange);
  const [moving, setMoving] = useState(false);
  return (
    <OtherActions label={place === null ? 'Endroit des échanges' : PLACE_LABELS[place.kind]} openWhen={place === null || isBigPlace(exchange)}>
      {place === null ? (
        <p>Cet ordinateur ne sait pas où l’équipe échange. Indiquez le dossier partagé ou le serveur.</p>
      ) : (
        <>
          <PlaceLine place={place} />
          <p className="muted small">{PLACE_NOTES[place.kind]}</p>
          {size !== null && <p className={isBigPlace(exchange) ? 'banner banner-warning' : 'muted small'}>{size}</p>}
        </>
      )}
      <Button onClick={() => setMoving(true)}>{place === null ? 'Indiquer l’endroit…' : 'Changer d’endroit…'}</Button>
      {moving && <MoveDialog now={place} onClose={() => setMoving(false)} />}
    </OtherActions>
  );
}

function ActiveTeam({ team }: { team: TeamActiveView }) {
  const nav = useContext(NavigationContext);
  const [part, setPart] = useState<PartKey>(nav && sectionAnchorOf(nav.route, TEAM_SECTION_KEY) === REVIEW_ANCHOR ? 'review' : 'members');
  const review = useReview();
  const exchange = useExchange(team);
  const place = exchange.data?.place ?? null;
  return (
    <>
      <ExchangeLine exchange={exchange} held={heldNote(team)} />
      <ConflictsPart team={team} />
      <RequestsPart team={team} />
      <Tabs tabs={[...PARTS, { key: 'review', label: reviewTabLabel(review.data) }]} active={part} onChange={setPart} label="Équipe" panelClassName="tab-panel team-part">
        {part === 'members' && <MembersPart team={team} place={place} />}
        {part === 'projects' && <ProjectsPart team={team} />}
        {part === 'profiles' && <ProfilesPart team={team} />}
        {part === 'review' && <ReviewPart review={review} />}
      </Tabs>
      {exchange.data && <PlacePart exchange={exchange.data} />}
    </>
  );
}

export function TeamPage() {
  const q = useTeam();
  const team = q.data;
  const { error } = q;
  return (
    <div className="page team-page">
      <header className="page-header">
        <h1>{team?.kind === 'active' ? `${TEAM_SECTION_LABEL} ${quoted(team.name)}` : TEAM_SECTION_LABEL}</h1>
      </header>
      <ErrorBanner error={error} />
      {!team && !error && <Spinner />}
      {team?.kind === 'none' && <TeamStart removed={null} />}
      {team?.kind === 'removed' && <TeamStart removed={team} />}
      {team?.kind === 'joining' && <TeamJoining joining={team} />}
      {team?.kind === 'active' && <ActiveTeam key={team.id} team={team} />}
    </div>
  );
}
