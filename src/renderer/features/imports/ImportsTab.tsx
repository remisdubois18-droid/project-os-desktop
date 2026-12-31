/** Onglet « Imports » d'un projet (UC-06) : lots d'import tracés, nouvel import, import de documents existants. */
import { useState } from 'react';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { PageActions } from '../../components/page-actions';
import type { ProjectContext } from '../types';
import { BatchEntry } from './BatchReport';
import { DocumentsImport } from './DocumentsImport';
import { BoardImport } from './BoardImport';
import { useNavigation } from '../../shell/navigation';
import { ImportWizard } from './ImportWizard';
import { everyTypeWritable, readOnlyNote } from '../../../core/domain/project-writable';
import { teamTabNote } from '../../../core/domain/team-tabs';

export function ImportsTab({ ctx }: { ctx: ProjectContext }) {
  const [mode, setMode] = useState<'list' | 'file' | 'documents' | 'board'>('list');
  const [boardPath, setBoardPath] = useState('');
  const nav = useNavigation();
  const batches = useQuery(
    () => call('imports.list', { projectId: ctx.project.id }),
    [ctx.project.id],
    (notices) => notices.some((n) => n.projectId === ctx.project.id),
  );
  const writable = everyTypeWritable(ctx.project);
  const hasDocuments = typesWithTrait(ctx.method.definition, 'document').length > 0;

  const openBoard = (path: string) => {
    setBoardPath(path);
    setMode('board');
  };

  if (mode === 'file') return <ImportWizard fixedProjectId={ctx.project.id} onFinished={() => setMode('list')} onBoard={openBoard} />;
  if (mode === 'board') {
    return <BoardImport fixedProjectId={ctx.project.id} initialPath={boardPath} onFinished={() => setMode('list')} onOpenBoard={(projectId, viewKey) => nav.navigate({ kind: 'project', projectId, ...(viewKey ? { tab: `view:${viewKey}` } : {}) })} />;
  }
  if (mode === 'documents') return <DocumentsImport ctx={ctx} onFinished={() => setMode('list')} />;

  return (
    <div className="imports-tab">
      <div className="section-header">
        <h2 className="sr-only">Imports</h2>
        {writable && (
          <PageActions>
            <Button variant="primary" onClick={() => setMode('file')}>
              Importer un fichier…
            </Button>
            {hasDocuments && <Button onClick={() => setMode('documents')}>Importer des documents…</Button>}
          </PageActions>
        )}
        {/* Sous le titre : à côté des deux autres, il faisait passer le geste principal sous la ligne du titre. */}
        {writable && <Button onClick={() => openBoard('')}>Reprendre un tableau Planner ou Trello…</Button>}
      </div>
      {!writable && <p className="muted">{readOnlyNote(ctx.project) ?? teamTabNote(ctx.project, ctx.method.definition, 'tab:imports') ?? 'Projet clôturé ou archivé : l’import n’est plus possible ; les lots restent consultables.'}</p>}
      {batches.error && <ErrorBanner error={batches.error} />}
      {!batches.data ? (
        <Spinner />
      ) : batches.data.length === 0 ? (
        <EmptyState title="Aucun import pour ce projet">Les imports réalisés apparaîtront ici avec leur fichier, leurs correspondances et le résultat de chaque ligne.</EmptyState>
      ) : (
        <ul className="imports-batches" aria-label="Lots d’import">
          {batches.data.map((b) => (
            <BatchEntry key={`${b.id}:${b.revertedAt ?? ''}:${b.revertible.ok}`} batch={b} writable={writable} />
          ))}
        </ul>
      )}
    </div>
  );
}
