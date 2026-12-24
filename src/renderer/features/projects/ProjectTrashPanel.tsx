/**
 * Section « Supprimer ce projet » de la « Fiche projet » et fenêtre de confirmation (A5, UC-37). Rien n'est effacé :
 * le geste se défait en un clic depuis « Projets », rubrique « Supprimés ». Le focus de la fenêtre part sur « Annuler ».
 * Projet partagé avec une équipe : la suppression vaut pour tout le monde, et la fenêtre nomme les personnes.
 */
import { useContext, useState, type ReactNode } from 'react';
import type { Project } from '../../../core/contracts/entities';
import type { SharedReach } from '../../../core/team/reach';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import type { ProjectContext } from '../types';
import { setProjectsNotice } from './TrashedProjects';
import { SharedProjectWarning, useSharedProject } from './SharedProjectWarning';
import {
  DELETE_SECTION_INTRO,
  DELETE_SECTION_SHARED_INTRO,
  DELETE_SECTION_TITLE,
  deleteDialogLines,
  deleteDialogTitle,
  deleteEverywhere,
  projectDeletedMessage,
} from './project-trash-model';
import { TimerNotice } from './time/StopTimer';
import './project-trash.css';
import { ownerNote } from '../../../core/domain/project-writable';

/** Section (présentation seule, rendu statique testé). */
export function ProjectTrashSectionView({ project, onAsk }: { project: Pick<Project, 'name'> & Partial<Pick<Project, 'status' | 'teamRights'>>; onAsk: () => void }) {
  const notMine = ownerNote(project);
  return (
    <section className="card ptrash-section" aria-labelledby="ptrash-title">
      <h2 id="ptrash-title">{DELETE_SECTION_TITLE}</h2>
      <p className="small muted">{project.teamRights ? DELETE_SECTION_SHARED_INTRO : DELETE_SECTION_INTRO}</p>
      <p>
        <Button variant="danger" aria-label={`Supprimer le projet « ${project.name} »`} disabled={notMine !== null} onClick={onAsk}>
          Supprimer le projet…
        </Button>
        {notMine && <span className="small muted"> {notMine}</span>}
      </p>
    </section>
  );
}

/** Fenêtre de confirmation (présentation seule) : titre qui nomme le projet en entier, focus sur « Annuler ». */
export function DeleteProjectDialogView({
  project,
  itemCount,
  busy,
  error,
  shared = null,
  warning,
  notice,
  onCancel,
  onConfirm,
}: {
  project: Pick<Project, 'name' | 'status'>;
  itemCount: number;
  busy: boolean;
  error: ApiError | null;
  /** Le projet part aussi chez d'autres : le bouton le dit, `warning` nomme les personnes. */
  shared?: SharedReach | null;
  warning?: ReactNode;
  notice?: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      title={deleteDialogTitle(project.name)}
      onClose={onCancel}
      footer={
        <>
          <Button data-autofocus onClick={onCancel}>
            Annuler
          </Button>
          <Button variant="danger" aria-disabled={busy ? 'true' : undefined} onClick={() => !busy && onConfirm()}>
            {busy ? 'Suppression…' : shared ? deleteEverywhere(shared) : 'Supprimer le projet'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {warning}
      {notice}
      <ul className="ptrash-lines">
        {deleteDialogLines(project, itemCount).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Modal>
  );
}

export function ProjectTrashPanel({ project, ctx }: { project: Project; ctx: ProjectContext }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <ProjectTrashSectionView project={project} onAsk={() => setAsking(true)} />
      {asking && <DeleteProjectDialog project={project} itemCount={ctx.items.length} onClose={() => setAsking(false)} />}
    </>
  );
}

function DeleteProjectDialog({ project, itemCount, onClose }: { project: Project; itemCount: number; onClose: () => void }) {
  const navigation = useContext(NavigationContext);
  const shared = useSharedProject(project);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('projects.delete', { id: project.id, rev: project.rev });
      // La page « Projets » s'ouvre, son titre prend le focus et son message annonce où retrouver le projet.
      setProjectsNotice(projectDeletedMessage(project.name, shared.reach !== null));
      navigation?.navigate({ kind: 'projects' });
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };

  return (
    <DeleteProjectDialogView
      project={project}
      itemCount={itemCount}
      busy={busy || shared.stopping}
      error={error}
      shared={shared.reach}
      warning={<SharedProjectWarning shared={shared} gesture="delete" disabled={busy} />}
      notice={<TimerNotice scope={{ projectId: project.id }} once="le projet supprimé" />}
      onCancel={() => {
        if (!busy && !shared.stopping) onClose();
      }}
      onConfirm={() => void confirm()}
    />
  );
}
