/**
 * Avis affiché à la place d'un projet supprimé (A5, UC-37) : lien profond vers un projet supprimé, ou projet supprimé
 * pendant qu'il est ouvert (aussi par un autre poste). Aucun onglet du projet n'est rendu : il n'y a donc aucun bouton
 * d'écriture à retirer. Le titre prend le focus à l'arrivée.
 */
import { useEffect, useRef, useState, type Ref } from 'react';
import type { Project } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { useNavigation } from '../../shell/navigation';
import { ownsProject } from '../../../core/domain/project-writable';
import { projectRestoredMessage, trashedNoticeBody, trashedNoticeTitle } from './project-trash-model';
import './project-trash.css';

/** Avis (présentation seule, rendu statique testé). */
export function TrashedProjectNoticeView({
  project,
  busy,
  error,
  onRestore,
  onBack,
  sectionRef,
}: {
  project: Pick<Project, 'name' | 'deletedAt' | 'updatedBy' | 'teamRights'>;
  busy: boolean;
  error: ApiError | null;
  onRestore: () => void;
  onBack: () => void;
  sectionRef?: Ref<HTMLElement>;
}) {
  /** Projet partagé : seul un responsable le restaure, pour tout le monde. */
  const mine = ownsProject(project);
  return (
    <div className="page">
      <section className="card ptrash-notice" aria-labelledby="ptrash-notice-title" tabIndex={-1} ref={sectionRef} data-testid="trashed-project-notice">
        <h1 id="ptrash-notice-title">{trashedNoticeTitle(project.name)}</h1>
        <p>{trashedNoticeBody(project)}</p>
        {!mine && <p>Pour le retrouver, demandez à {project.updatedBy} de le restaurer.</p>}
        <ErrorBanner error={error} />
        <div className="ptrash-actions">
          {mine && (
            <Button variant="primary" aria-disabled={busy ? 'true' : undefined} onClick={() => !busy && onRestore()}>
              Restaurer le projet
            </Button>
          )}
          <Button variant={mine ? 'secondary' : 'primary'} onClick={onBack}>
            Retour aux projets
          </Button>
        </div>
      </section>
    </div>
  );
}

export function TrashedProjectNotice({ project }: { project: Project }) {
  const { navigate } = useNavigation();
  const toast = useToast();
  const ref = useRef<HTMLElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [project.id]);

  const restore = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('projects.restore', { id: project.id, rev: project.rev });
      toast.success(projectRestoredMessage(project.name, project.teamRights !== undefined));
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TrashedProjectNoticeView
      project={project}
      busy={busy}
      error={error}
      onRestore={() => void restore()}
      onBack={() => navigate({ kind: 'projects' })}
      sectionRef={ref}
    />
  );
}
