/**
 * Onglet « Schémas » d'un projet (chantier SCHEMAS, UC-16 et UC-21) : liste des schémas du projet (ce sont des documents),
 * création, ouverture dans l'éditeur. La liste passe par `call`.
 */
import { useEffect, useRef, useState } from 'react';
import { useAskedOnce } from '../../components/asked-once';
import { peekOpenRequest, takeOpenRequest } from '../../components/diagram/open-request';
import { useQuery } from '../../api/hooks';
import { call } from '../../api/client';
import { Button, EmptyState, ErrorBanner, formatDateTime, Spinner } from '../../components/ui';
import { PageActions } from '../../components/page-actions';
import type { ProjectContext } from '../types';
import { DiagramEditor } from './DiagramEditor';
import { editorExtras } from './extras';
import { NewDiagramDialog } from './NewDiagramDialog';
import './diagrams.css';
import { projectWritable } from '../../../core/domain/project-writable';

const EMPTY_TEXT = 'Un schéma se dessine ici et se range parmi les documents du projet\u00a0: chaque enregistrement fait une nouvelle version, les précédentes sont gardées. Un plan textuel accompagne toujours le dessin.';

export function DiagramsTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const requested = useAskedOnce(() => peekOpenRequest(projectId), () => takeOpenRequest(projectId));
  const [open, setOpen] = useState<string | null>(requested);
  const [creating, setCreating] = useState(false);
  const list = useQuery(
    () => call('documents.listDiagrams', { projectId }).then((d) => d ?? []),
    [projectId],
    (notices) => notices.some((n) => n.projectId === projectId),
  );
  // Un autre projet : l'éditeur ouvert ne vaut plus (au montage, la demande d'ouverture a déjà été lue ci-dessus).
  const shownProject = useRef(projectId);
  useEffect(() => {
    if (shownProject.current === projectId) return;
    shownProject.current = projectId;
    setOpen(takeOpenRequest(projectId));
  }, [projectId]);
  const writable = projectWritable(ctx.project, 'documents');

  if (open) return <DiagramEditor ctx={ctx} documentId={open} onClose={() => setOpen(null)} extras={editorExtras} />;
  const diagrams = list.data ?? [];
  return (
    <div data-testid="diagrams-tab">
      {writable && (
        <PageActions>
          <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)} data-testid="diagram-new">
            Nouveau schéma
          </Button>
        </PageActions>
      )}
      <ErrorBanner error={list.error} />
      {list.loading && !list.data ? (
        <Spinner />
      ) : !list.data ? null : diagrams.length === 0 ? (
        <EmptyState title="Aucun schéma dans ce projet">{EMPTY_TEXT}</EmptyState>
      ) : (
        <ul className="diagrams-list">
          {diagrams.map((d) => (
            <li key={d.item.id}>
              <button type="button" className="diagrams-row" onClick={() => setOpen(d.item.id)} data-item-ref={d.item.ref} data-diagram-row={d.item.id}>
                <span className="diagrams-row-title">
                  <span className="ref">{d.item.ref}</span> {d.item.title}
                </span>
                <span className="muted small">
                  {d.typeLabel}
                  {d.currentVersion !== null ? ` · version ${d.currentVersion}` : ''} · modifié le {formatDateTime(d.updatedAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {creating && (
        <NewDiagramDialog
          ctx={ctx}
          onClose={() => setCreating(false)}
          onDone={(id) => {
            setCreating(false);
            setOpen(id);
          }}
        />
      )}
    </div>
  );
}
