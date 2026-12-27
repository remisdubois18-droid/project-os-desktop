/**
 * Espace « Projet » sans projet ouvert (D-348) : les projets actifs à ouvrir, et un lien vers la liste complète du
 * portefeuille (projets clôturés, archivés, création).
 */
import type { ProjectSummary } from '../../core/contracts/entities';
import type { ApiError } from '../api/client';
import { Button, EmptyState, ErrorBanner, Spinner } from '../components/ui';
import { useCreateProject } from '../features/projects/use-create-project';

export function ProjectChoicePage({
  projects,
  error,
  onOpen,
  onAll,
}: {
  projects: readonly ProjectSummary[] | null | undefined;
  error: ApiError | null;
  onOpen: (projectId: string) => void;
  onAll: () => void;
}) {
  const create = useCreateProject();
  return (
    <div className="page project-choice">
      {create.dialog}
      <header className="page-header">
        <div>
          <h1>Choisir un projet</h1>
          <p className="muted">Le menu de gauche montrera tout ce qui concerne le projet choisi.</p>
        </div>
        <Button onClick={onAll}>Tous les projets</Button>
      </header>
      {error ? (
        <ErrorBanner error={error} />
      ) : !projects ? (
        <Spinner />
      ) : projects.length === 0 ? (
        <EmptyState title="Aucun projet actif" action={create.button}>
          Vos projets clôturés ou archivés restent dans « Tous les projets ».
        </EmptyState>
      ) : (
        <ul className="project-choice-list">
          {projects.map((p) => (
            <li key={p.id}>
              <button type="button" className="project-choice-open" onClick={() => onOpen(p.id)}>
                <span className="project-choice-name">{p.name}</span>
                {p.code && <span className="muted small">{p.code}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
