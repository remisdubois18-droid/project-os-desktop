/**
 * Action « Aperçu du texte » d'une version de document (mission 4 de L) : texte lu par l'adaptateur du format ou par un
 * lecteur en lecture seule (formats importés comme pièce : XML Word 2003, `.eml`, dessin et formule ODF, `.vsdx`).
 * Fidélité F1 (texte seul) ; le fichier s'ouvre dans l'éditeur du poste pour le reste.
 */
import { useState } from 'react';
import { PREVIEW_TRUNCATED_PREFIX } from '../../../core/contracts/api/documents';
import { ONE_LOSS_LABELS } from '../../../core/documents/one';
import { call } from '../../api/client';
import { plural } from '../../components/text';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';

function PreviewModal({ documentId, versionId, version, onClose }: { documentId: string; versionId: string; version: number; onClose: () => void }) {
  const preview = useQuery(() => call('documents.previewFile', { documentId, versionId }), [documentId, versionId], undefined, { long: true });
  return (
    <Modal title={`Aperçu du texte — version ${version}`} onClose={onClose} wide footer={<Button onClick={onClose}>Fermer</Button>}>
      <p className="muted small">Texte seul : la mise en forme, les images et les pièces jointes ne sont pas montrées. Pour voir le document tel quel, utilisez « Voir ».</p>
      {preview.error && <ErrorBanner error={preview.error} />}
      {!preview.data && !preview.error && <Spinner />}
      {preview.data?.paragraphs[0]?.startsWith(PREVIEW_TRUNCATED_PREFIX) && (
        <p className="documents-preview-truncated" role="status">
          {preview.data.paragraphs[0]}
        </p>
      )}
      {preview.data && (
        <div className="documents-preview" data-preview-file={preview.data.fileName}>
          {preview.data.one ? (
            <>
              <div role="status" className="notice">
                <p>Lecture du texte de {plural(preview.data.one.pages.length, 'page', 'pages')} OneNote. Le fichier original entier est conservé dans cette version.</p>
                {preview.data.one.losses.length > 0 && (
                  <ul aria-label="Limites de la lecture OneNote">
                    {preview.data.one.losses.map((loss, k) => (
                      <li key={k}>{ONE_LOSS_LABELS[loss.kind]} : {loss.count}{loss.pageIndex !== undefined ? ` (page ${loss.pageIndex + 1})` : ''}.</li>
                    ))}
                  </ul>
                )}
              </div>
              {preview.data.one.pages.map((page) => (
                <section key={page.index} aria-label={`Page ${page.index + 1}`}>
                  <h3>Page {page.index + 1}</h3>
                  {page.paragraphCount === 0 && <p className="muted">Cette page ne contient pas de paragraphe lisible.</p>}
                  {preview.data!.paragraphs.slice(page.paragraphStart, page.paragraphStart + page.paragraphCount).map((p, k) => <p key={k}>{p || ' '}</p>)}
                </section>
              ))}
            </>
          ) : preview.data.paragraphs.map((p, k) => <p key={k}>{p || ' '}</p>)}
        </div>
      )}
    </Modal>
  );
}

export function PreviewFileAction({ documentId, versionId, version }: { documentId: string; versionId: string; version: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} data-preview-version={version}>
        Aperçu du texte
      </Button>
      {open && <PreviewModal documentId={documentId} versionId={versionId} version={version} onClose={() => setOpen(false)} />}
    </>
  );
}
