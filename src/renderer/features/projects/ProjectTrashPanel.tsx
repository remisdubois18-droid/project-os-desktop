/**
 * Section « Supprimer ce projet » de la « Fiche projet » et fenêtre de confirmation (A5, UC-37). Rien n'est effacé :
 * le geste se défait en un clic depuis « Projets », rubrique « Supprimés ». Droits lus sans trace (`readProjectRights`) :
 * aucun refus n'est inscrit au Journal par l'ouverture de la fiche. Le focus de la fenêtre part sur « Annuler ».
 */
import { useContext, useState } from 'react';
import type { Project } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { readProjectRights } from '../../components/permissions';
import { useReadsEachItem } from './views/use-sort-state';
import { NoRightNote } from '../../components/pilot-rights';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import type { ProjectContext } from '../types';
import { setProjectsNotice } from './TrashedProjects';
import {
  DELETE_SECTION_INTRO,
  DELETE_SECTION_TITLE,
  NO_DELETE_PROJECT_RIGHT,
  deleteDialogLines,
  deleteDialogTitle,
  projectDeletedMessage,
} from './project-trash-model';
import './project-trash.css';

/** Section (présentation seule, rendu statique testé) : `can` nul tant que les droits ne sont pas lus. */
export function ProjectTrashSectionView({ project, can, onAsk }: { project: Pick<Project, 'name'> & Partial<Pick<Project, 'status'>>; can: boolean | null; onAsk: () => void }) {
  if (can === null) return null;
  return (
    <section className="card ptrash-section" aria-labelledby="ptrash-title">
      <h2 id="ptrash-title">{DELETE_SECTION_TITLE}</h2>
      {can ? (
        <>
          <p className="small muted">{DELETE_SECTION_INTRO}</p>
          <p>
            <Button variant="danger" aria-label={`Supprimer le projet « ${project.name} »`} onClick={onAsk}>
              Supprimer le projet…
            </Button>
          </p>
        </>
      ) : (
        <NoRightNote>{NO_DELETE_PROJECT_RIGHT}</NoRightNote>
      )}
    </section>
  );
}

/** Fenêtre de confirmation (présentation seule) : titre qui nomme le projet en entier, focus sur « Annuler ». */
export function DeleteProjectDialogView({
  project,
  itemCount,
  readsEach = true,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  project: Pick<Project, 'name' | 'status'>;
  itemCount: number;
  /** Le compte lit chaque élément du projet (décision (f), relance 1 de 1b) ; sinon le nombre est dit « que vous lisez ». */
  readsEach?: boolean;
  busy: boolean;
  error: ApiError | null;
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
            {busy ? 'Suppression…' : 'Supprimer le projet'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <ul className="ptrash-lines">
        {deleteDialogLines(project, itemCount, readsEach).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Modal>
  );
}

/** Droit de supprimer le projet, lu sans trace ; `null` tant qu'il n'est pas lu ; lecture en échec : le noyau décidera à l'appel. */
function useDeleteRight(project: Pick<Project, 'id' | 'copy'>): boolean | null {
  const q = useQuery(
    async () => (await (await readProjectRights(['projects.delete'])).forProject(project.id, project.copy === true))('projects.delete'),
    [project.id],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (q.error && q.data === undefined) return true;
  return q.data ?? null;
}

export function ProjectTrashPanel({ project, ctx }: { project: Project; ctx: ProjectContext }) {
  const navigation = useContext(NavigationContext);
  const can = useDeleteRight(project);
  // Décision (f) : « N éléments » seulement pour qui lit chaque élément ; non lu encore ou lecture partielle : « que vous lisez » (au plus prudent).
  const readsEach = useReadsEachItem(project) === true;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('projects.delete', { id: project.id, rev: project.rev });
      // La page « Projets » s'ouvre, son titre prend le focus et son message annonce où retrouver le projet.
      setProjectsNotice(projectDeletedMessage(project.name));
      navigation?.navigate({ kind: 'projects' });
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };

  return (
    <>
      <ProjectTrashSectionView project={project} can={can} onAsk={() => setAsking(true)} />
      {asking && (
        <DeleteProjectDialogView
          project={project}
          itemCount={ctx.items.length}
          readsEach={readsEach}
          busy={busy}
          error={error}
          onCancel={() => {
            if (!busy) setAsking(false);
          }}
          onConfirm={() => void confirm()}
        />
      )}
    </>
  );
}
