/** En-tête d'un projet (D-1363) : le partager avec l'équipe, ou voir et régler qui y a accès. Rien tant qu'il n'y a pas d'équipe. */
import { useState } from 'react';
import type { TeamActiveView } from '../../../core/contracts/api/team';
import type { Project } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, Modal } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { ProjectAccess, ShareDialog } from './ProjectAccess';
import { quoted } from './team-texts';
import { BANNER_EVERY_MS, useReread, useTeam } from './use-team';

export function ProjectSharing({ project }: { project: Project }) {
  const team = useTeam(BANNER_EVERY_MS).data;
  if (team?.kind === 'active') return project.teamRights ? <SharedWith team={team} project={project} /> : project.status === 'active' && team.relink === null ? <ShareButton team={team} project={project} /> : null;
  return project.teamRights ? <Badge title="Ce projet est partagé avec votre équipe.">Partagé</Badge> : null;
}

function ShareButton({ team, project }: { team: TeamActiveView; project: Project }) {
  const q = useQuery(() => call('team.project', { projectId: project.id }), [project.id, team.id]);
  useReread(q.reload, BANNER_EVERY_MS);
  const [isOpen, setIsOpen] = useState(false);
  // Fenêtre déjà ouverte : la réponse d'un autre passage ne la ferme pas pendant la saisie.
  if (!isOpen && !(q.data?.projectId === project.id && !q.data.shared && q.data.canManage)) return null;
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setIsOpen(true)}>
        Partager avec l’équipe…
      </Button>
      {isOpen && <ShareDialog team={team} project={project} onClose={() => setIsOpen(false)} />}
    </>
  );
}

function SharedWith({ team, project }: { team: TeamActiveView; project: Project }) {
  const nav = useNavigation();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <>
      <Button size="sm" variant="ghost" title="Ce projet est partagé avec votre équipe." aria-label="Partagé : qui a accès à ce projet" onClick={() => setIsOpen(true)}>
        Partagé
      </Button>
      {isOpen && (
        <Modal title={`Partage de ${quoted(project.name)}`} onClose={close} ownQuestion footer={<Button onClick={close}>Fermer</Button>}>
          <ProjectAccess
            team={team}
            project={project}
            onApart={(projectId) => {
              close();
              nav.navigate({ kind: 'project', projectId });
            }}
          />
        </Modal>
      )}
    </>
  );
}
