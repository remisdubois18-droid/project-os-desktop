/** Rubrique « Équipe » (D-536) : l'état des échanges d'abord, les demandes à répondre, puis les personnes, les projets et les profils. */
import { useContext, useState } from 'react';
import type { TeamActiveView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { OtherActions } from '../../components/OtherActions';
import { Button, ErrorBanner, Modal, Spinner, Tabs } from '../../components/ui';
import { NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import { ConflictsPart } from './ConflictsPart';
import { ExchangeLine } from './ExchangeLine';
import { MembersPart } from './MembersPart';
import { PlaceField } from './PlaceField';
import { ProfilesPart } from './ProfilesPart';
import { ProjectsPart } from './ProjectsPart';
import { RequestsPart } from './RequestsPart';
import { REVIEW_ANCHOR, reviewTabLabel } from './review/review-texts';
import { ReviewPart } from './review/ReviewPart';
import { useReview } from './review/use-review';
import { TeamJoining, TeamStart } from './TeamStart';
import { TEAM_SECTION_KEY, TEAM_SECTION_LABEL } from './team-texts';
import { useExchange, useTeam, stay, useTeamRunner } from './use-team';

const PARTS = [
  { key: 'members', label: 'Membres' },
  { key: 'projects', label: 'Projets partagés' },
  { key: 'profiles', label: 'Profils' },
] as const;
type PartKey = (typeof PARTS)[number]['key'] | 'review';

function MoveDialog({ onClose }: { onClose: () => void }) {
  const runner = useTeamRunner();
  const [folder, setFolder] = useState<string | null>(null);
  const move = async () => {
    if (folder !== null && (await runner.run(() => call('team.movePlace', { folderPath: folder }), 'Dossier de l’équipe changé'))) onClose();
  };
  return (
    <Modal
      title="Le dossier de l’équipe a changé de place"
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <Button variant="primary" disabled={folder === null || runner.busy} onClick={() => void move()}>
            Utiliser ce dossier
          </Button>
          <Button disabled={runner.busy} onClick={onClose}>
            Annuler
          </Button>
        </>
      }
    >
      <ErrorBanner error={runner.error} />
      <p>Déplacez d’abord le dossier entier. Chaque personne refait ensuite ce choix sur son ordinateur.</p>
      <PlaceField purpose="move" folder={folder} onChange={setFolder} runner={runner} />
    </Modal>
  );
}

function Place({ folderPath }: { folderPath: string }) {
  const [moving, setMoving] = useState(false);
  return (
    <OtherActions label="Dossier partagé de l’équipe">
      <p>
        <span className="team-path">{folderPath}</span>
      </p>
      <p className="muted small">Les échanges y sont chiffrés. Ne changez pas son contenu à la main.</p>
      <Button onClick={() => setMoving(true)}>Il a changé de place…</Button>
      {moving && <MoveDialog onClose={() => setMoving(false)} />}
    </OtherActions>
  );
}

function ActiveTeam({ team }: { team: TeamActiveView }) {
  const nav = useContext(NavigationContext);
  const [part, setPart] = useState<PartKey>(nav && sectionAnchorOf(nav.route, TEAM_SECTION_KEY) === REVIEW_ANCHOR ? 'review' : 'members');
  const review = useReview();
  const exchange = useExchange(team);
  const place = exchange.data?.place ?? null;
  const folderPath = place?.kind === 'folder' ? place.folderPath : null;
  return (
    <>
      <ExchangeLine exchange={exchange} />
      <ConflictsPart team={team} />
      <RequestsPart team={team} />
      <Tabs tabs={[...PARTS, { key: 'review', label: reviewTabLabel(review.data) }]} active={part} onChange={setPart} label="Équipe" panelClassName="tab-panel team-part">
        {part === 'members' && <MembersPart team={team} folderPath={folderPath} />}
        {part === 'projects' && <ProjectsPart team={team} />}
        {part === 'profiles' && <ProfilesPart team={team} />}
        {part === 'review' && <ReviewPart review={review} />}
      </Tabs>
      {folderPath !== null && <Place folderPath={folderPath} />}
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
        <h1>{team?.kind === 'active' ? `${TEAM_SECTION_LABEL} « ${team.name} »` : TEAM_SECTION_LABEL}</h1>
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
