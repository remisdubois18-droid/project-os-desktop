/** Onglet « Projets partagés » : lesquels, qui en est responsable, et qui peut les ouvrir. */
import { useState } from 'react';
import type { TeamActiveView } from '../../../core/contracts/api/team';
import { Button, EmptyState, Modal } from '../../components/ui';
import { plural } from '../../components/text';
import { useNavigation } from '../../shell/navigation';
import { ProjectAccess, ShareDialog } from './ProjectAccess';
import { copyNote, orphanNote } from './project-texts';
import { ownersText } from './team-texts';

export function ProjectsPart({ team }: { team: TeamActiveView }) {
  const nav = useNavigation();
  const [sharing, setSharing] = useState(false);
  const [managing, setManaging] = useState<string | null>(null);
  const share = team.relink === null && (
    <Button variant="primary" onClick={() => setSharing(true)}>
      Partager un projet…
    </Button>
  );
  const managed = team.projects.find((p) => p.id === managing);
  // Partage arrêté : la fenêtre ne doit pas revenir seule si le projet est partagé de nouveau.
  if (managing !== null && !managed) setManaging(null);
  return (
    <>
      {team.projects.length === 0 ? (
        <EmptyState title="Aucun projet partagé" action={share}>
          Les projets que l’équipe vous ouvre s’affichent ici. Vous pouvez aussi partager les vôtres.
        </EmptyState>
      ) : (
        <>
          <div className="team-part-head">
            <h2>{plural(team.projects.length, 'projet partagé', 'projets partagés')}</h2>
            {share}
          </div>
          <ul className="team-list">
            {team.projects.map((p) => (
              <li key={p.id} className="team-row" data-shared-project={p.name}>
                <div className="team-row-main">
                  <span className="team-row-title">
                    {p.here ? (
                      <button type="button" className="link-button" onClick={() => nav.navigate({ kind: 'project', projectId: p.id })}>
                        {p.name}
                      </button>
                    ) : (
                      p.name
                    )}
                  </span>
                  <span className="muted small">
                    {ownersText({ ...p, here: true })} · {plural(p.memberCount, 'personne', 'personnes')}
                  </span>
                  {p.ownerNames.length === 0 && <span className="small text-warning">{orphanNote(team, p.canNameOwners)}</span>}
                  {copyNote(p) && <span className="muted small">{copyNote(p)}</span>}
                </div>
                <Button size="sm" onClick={() => setManaging(p.id)} aria-label={`Accès au projet ${p.name}`}>
                  Accès…
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {sharing && <ShareDialog team={team} project={null} onClose={() => setSharing(false)} />}
      {managed && (
        <Modal title={`Accès à « ${managed.name} »`} onClose={() => setManaging(null)} footer={<Button onClick={() => setManaging(null)}>Fermer</Button>}>
          <ProjectAccess team={team} project={managed} />
        </Modal>
      )}
    </>
  );
}
