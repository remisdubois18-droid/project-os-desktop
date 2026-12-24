/** Fiche projet : qui, dans l'équipe, peut ouvrir ce projet. Rien tant qu'il n'y a pas d'équipe. */
import type { TeamActiveView } from '../../../core/contracts/api/team';
import { useNavigation } from '../../shell/navigation';
import { useTeam } from './use-team';
import { ProjectAccess } from './ProjectAccess';

export function ProjectTeamCard({ project }: { project: { id: string; name: string } }) {
  const q = useTeam();
  return q.data?.kind === 'active' ? <SharedCard team={q.data} project={project} /> : null;
}

function SharedCard({ team, project }: { team: TeamActiveView; project: { id: string; name: string } }) {
  const nav = useNavigation();
  return (
    <section className="card team-card" aria-label="Partage avec l’équipe" data-testid="project-team">
      <h2>Partage avec l’équipe</h2>
      <ProjectAccess team={team} project={project} onApart={(projectId) => nav.navigate({ kind: 'project', projectId })} />
    </section>
  );
}
