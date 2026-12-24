/**
 * Liste « Projets supprimés » de la page « Projets » (A5, UC-37) : une ligne par projet, « Restaurer {nom} » en un clic,
 * sans confirmation (le geste défait la suppression, qui se refait). Le statut du projet (actif, clôturé, archivé) est
 * conservé : restauré, il le retrouve. D-379 (DATA-N07) : « Effacer définitivement… » ouvre une fenêtre qui exige le nom du
 * projet tapé ; un projet clôturé ou archivé se restaure et se rouvre d'abord.
 */
import { useId, useRef, useState } from 'react';
import type { ProjectSummary } from '../../../core/contracts/entities';
import type { ProjectFolderRemovalReport } from '../../../core/contracts/project-folder';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, EmptyState, ErrorBanner, Modal, formatDateTime } from '../../components/ui';
import { SharedProjectWarning, useSharedProject } from './SharedProjectWarning';
import {
  eraseEverywhere,
  PURGE_PROJECT_BUTTON,
  PURGE_PROJECT_CONFIRM_LABEL,
  PURGE_PROJECT_LINES,
  PURGE_PROJECT_NOT_ACTIVE,
  projectPurgedMessage,
  purgeProjectDialogTitle,
  STATUS_WORD,
  TRASHED_EMPTY,
  TRASHED_LIST_TITLE,
  projectRestoredMessage,
  trashedProjects,
} from './project-trash-model';
import { TimerNotice } from './time/StopTimer';
import './project-trash.css';
import { ownerNote, ownsProject } from '../../../core/domain/project-writable';

/** Message à annoncer à l'arrivée sur la page « Projets » (après une suppression depuis la fiche) : lu une seule fois. */
let pendingNotice = '';
export function setProjectsNotice(message: string): void {
  pendingNotice = message;
}
export function takeProjectsNotice(): string {
  const m = pendingNotice;
  pendingNotice = '';
  return m;
}

/** Région d'annonce (présente avant le message : vide au départ, le texte y est posé ensuite). */
export function ProjectsNoticeRegion({ message }: { message: string }) {
  return (
    <p className="small ptrash-live" role="status" aria-live="polite" data-testid="projects-notice">
      {message}
    </p>
  );
}

/** Tableau (présentation seule, rendu statique testé). */
export function TrashedProjectsTable({
  projects,
  busyId,
  onRestore,
  onPurge,
}: {
  projects: readonly ProjectSummary[];
  busyId: string | null;
  onRestore: (project: ProjectSummary) => void;
  onPurge?: (project: ProjectSummary) => void;
}) {
  const rows = trashedProjects(projects);
  return (
    <div className="ptrash-list" data-testid="trashed-projects">
      {rows.length === 0 ? (
        <EmptyState title={TRASHED_EMPTY} />
      ) : (
        <div className="table-wrap">
          <table className="ptrash-table">
            <caption className="sr-only">{TRASHED_LIST_TITLE}</caption>
            <thead>
              <tr>
                <th scope="col">Projet</th>
                <th scope="col">Supprimé</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const busy = busyId === p.id;
                return (
                  <tr key={p.id} data-project-id={p.id}>
                    <td>
                      {p.name}
                      {p.code && <span className="muted"> · {p.code}</span>} <span className="muted small">({STATUS_WORD[p.status]})</span>
                    </td>
                    <td>
                      le {formatDateTime(p.deletedAt ?? p.updatedAt)} par {p.updatedBy}
                    </td>
                    <td className="ptrash-action">
                      <Button size="sm" aria-label={`Restaurer ${p.name}`} aria-disabled={busy ? 'true' : undefined} disabled={!ownsProject(p)} title={ownerNote(p) ?? undefined} onClick={() => !busy && onRestore(p)}>
                        {busy ? 'Restauration…' : 'Restaurer'}
                      </Button>
                      {onPurge &&
                        (p.status === 'active' ? (
                          <Button size="sm" variant="danger" aria-label={`Effacer définitivement ${p.name}`} disabled={busy || !ownsProject(p)} title={ownerNote(p) ?? undefined} onClick={() => onPurge(p)}>
                            {PURGE_PROJECT_BUTTON}
                          </Button>
                        ) : (
                          <span className="muted small"> {PURGE_PROJECT_NOT_ACTIVE}</span>
                        ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Restaure un projet supprimé : succès → message de la région d'annonce de la page, focus à la ligne suivante ou au titre. */
export function TrashedProjects({
  projects,
  announce,
  focusTitle,
  onErased,
}: {
  projects: readonly ProjectSummary[];
  announce: (message: string) => void;
  focusTitle: () => void;
  /** D-421 (SEC-N15) : instant de l'effacement définitif, pour que la page dise quelles sauvegardes en gardent une copie. */
  onErased?: (at: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const restore = async (p: ProjectSummary) => {
    const buttons = () => Array.from(box.current?.querySelectorAll<HTMLButtonElement>('button[aria-label^="Restaurer "]') ?? []);
    const index = buttons().findIndex((b) => b.getAttribute('aria-label') === `Restaurer ${p.name}`);
    setBusyId(p.id);
    setError(null);
    try {
      await call('projects.restore', { id: p.id, rev: p.rev });
      announce(projectRestoredMessage(p.name, p.teamRights !== undefined));
      // Le focus va à la ligne qui prend la place de celle restaurée, sinon au titre de la page.
      window.setTimeout(() => {
        const left = buttons();
        const next = left.length > 0 ? left[Math.min(Math.max(index, 0), left.length - 1)] : undefined;
        if (next) next.focus();
        else focusTitle();
      }, 200);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusyId(null);
    }
  };

  const [purging, setPurging] = useState<ProjectSummary | null>(null);

  return (
    <div ref={box}>
      <ErrorBanner error={error} />
      <TrashedProjectsTable projects={projects} busyId={busyId} onRestore={(p) => void restore(p)} onPurge={setPurging} />
      {purging && (
        <PurgeProjectDialog
          project={purging}
          onClose={() => setPurging(null)}
          onDone={(shared, folder) => {
            announce(projectPurgedMessage(purging.name, folder, shared));
            onErased?.(new Date().toISOString());
            setPurging(null);
            window.setTimeout(focusTitle, 200);
          }}
        />
      )}
    </div>
  );
}

/** Fenêtre d'effacement définitif (D-379) : le bouton n'agit que si le nom tapé est exactement celui du projet. Projet partagé : effacé chez tous, et dit avant. */
function PurgeProjectDialog({ project, onClose, onDone }: { project: ProjectSummary; onClose: () => void; onDone: (shared: boolean, folder?: ProjectFolderRemovalReport) => void }) {
  const shared = useSharedProject(project);
  const [typed, setTyped] = useState('');
  const [erasing, setBusy] = useState(false);
  const busy = erasing || shared.stopping;
  const [error, setError] = useState<ApiError | null>(null);
  const inputId = useId();
  const matches = typed.trim() === project.name.trim();
  const purge = async () => {
    if (!matches || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await call('trash.purgeProject', { projectId: project.id, confirmName: typed });
      onDone(shared.reach !== null, result.projectFolder);
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={purgeProjectDialogTitle(project.name)}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="danger" disabled={!matches || busy} onClick={() => void purge()}>
            {erasing ? 'Effacement…' : shared.reach ? eraseEverywhere(shared.reach) : 'Effacer définitivement'}
          </Button>
        </>
      }
    >
      <div data-testid="purge-project-dialog">
        <SharedProjectWarning shared={shared} gesture="erase" disabled={erasing} />
        <TimerNotice scope={{ projectId: project.id }} />
        {PURGE_PROJECT_LINES.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <label htmlFor={inputId}>{PURGE_PROJECT_CONFIRM_LABEL}</label>
        <input id={inputId} data-typing-ignored type="text" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} />
        <ErrorBanner error={error} />
      </div>
    </Modal>
  );
}
