/** Onglet « Imports » d'un projet (UC-06) : lots d'import tracés, nouvel import, import de documents existants. */
import { useState } from 'react';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { BatchEntry } from './BatchReport';
import { DocumentsImport, folderImportAllowed } from './DocumentsImport';
import { ImportWizard } from './ImportWizard';
import { projectWritable, readOnlyNote } from '../../../core/domain/project-writable';

export function ImportsTab({ ctx }: { ctx: ProjectContext }) {
  const [mode, setMode] = useState<'list' | 'file' | 'documents'>('list');
  const batches = useQuery(
    () => call('imports.list', { projectId: ctx.project.id }),
    [ctx.project.id],
    (notices) => notices.some((n) => n.projectId === ctx.project.id),
  );
  const writable = projectWritable(ctx.project);
  const hasDocuments = typesWithTrait(ctx.method.definition, 'document').length > 0;
  // Import d'un dossier (SEC-2b, REV-DO-3 e « boutons absents ») : proposé seulement si le compte peut enregistrer le lot
  // et créer des documents ; droits lus sans trace, relus à chaque changement de compte ou d'espace.
  const folderAllowed = useQuery(
    () => (writable && hasDocuments ? folderImportAllowed(ctx.project.id) : Promise.resolve(false)),
    [ctx.project.id, writable, hasDocuments],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  ).data === true;

  if (mode === 'file') return <ImportWizard fixedProjectId={ctx.project.id} onFinished={() => setMode('list')} />;
  if (mode === 'documents') return <DocumentsImport ctx={ctx} onFinished={() => setMode('list')} />;

  return (
    <div className="imports-tab">
      <div className="section-header">
        <h2>Imports</h2>
        {writable && (
          <div className="imports-actions">
            <Button variant="primary" onClick={() => setMode('file')}>
              Importer un fichier…
            </Button>
            {hasDocuments && folderAllowed && <Button onClick={() => setMode('documents')}>Importer des documents…</Button>}
          </div>
        )}
      </div>
      {!writable && <p className="muted">{readOnlyNote(ctx.project) ?? 'Projet clôturé ou archivé : l’import n’est plus possible ; les lots restent consultables.'}</p>}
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
