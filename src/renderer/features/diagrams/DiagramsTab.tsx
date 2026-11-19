/**
 * Onglet « Schémas » d'un projet (chantier SCHEMAS, UC-16 et UC-21) : liste des schémas du projet (ce sont des documents),
 * création, ouverture dans l'éditeur. La liste passe par `callIfAllowed` : sans le droit de lister les documents, aucun appel
 * n'est fait (aucun refus inscrit au Journal).
 */
import { useEffect, useRef, useState } from 'react';
import { takeOpenRequest } from '../../components/diagram/open-request';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { Badge, Button, EmptyState, ErrorBanner, formatDateTime, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { DiagramEditor } from './DiagramEditor';
import { editorExtras } from './extras';
import { NewDiagramDialog } from './NewDiagramDialog';
import './diagrams.css';

const EMPTY_TEXT = 'Un schéma se dessine ici et se range parmi les documents du projet : chaque enregistrement fait une nouvelle version, les précédentes sont gardées. Un plan textuel accompagne toujours le dessin.';

export function DiagramsTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const [open, setOpen] = useState<string | null>(() => takeOpenRequest(projectId));
  const [creating, setCreating] = useState(false);
  const list = useQuery(
    () => callIfAllowed('documents.listDiagrams', { projectId }, projectId).then((d) => d ?? []),
    [projectId],
    (notices) => notices.some((n) => n.projectId === projectId),
  );
  const canCreate = useQuery(() => permissionFor('documents.createDiagram', projectId).then((p) => p !== 'no'), [projectId], () => false);
  // Un autre projet : l'éditeur ouvert ne vaut plus (au montage, la demande d'ouverture a déjà été lue ci-dessus).
  const shownProject = useRef(projectId);
  useEffect(() => {
    if (shownProject.current === projectId) return;
    shownProject.current = projectId;
    setOpen(takeOpenRequest(projectId));
  }, [projectId]);
  const writable = ctx.project.status === 'active';

  if (open) return <DiagramEditor ctx={ctx} documentId={open} onClose={() => setOpen(null)} extras={editorExtras} />;
  const diagrams = list.data ?? [];
  return (
    <div data-testid="diagrams-tab">
      <div className="diagrams-toolbar">
        <h2 className="diagrams-toolbar-title">Schémas</h2>
        <span className="diagrams-toolbar-spacer" />
        {writable && canCreate.data === true && (
          <Button variant="primary" onClick={() => setCreating(true)} data-testid="diagram-new">
            Nouveau schéma
          </Button>
        )}
      </div>
      <ErrorBanner error={list.error} />
      {list.loading && !list.data ? (
        <Spinner />
      ) : diagrams.length === 0 ? (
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
                {d.archived && <Badge tone="muted">Archivé</Badge>}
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
