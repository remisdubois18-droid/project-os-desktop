/**
 * Action « Aperçu du texte » d'une version de document (mission 4 de L) : texte lu par l'adaptateur du format ou par un
 * lecteur en lecture seule (formats importés comme pièce : XML Word 2003, `.eml`, dessin et formule ODF, `.vsdx`).
 * Fidélité F1 (texte seul) ; le fichier s'ouvre dans l'éditeur du poste pour le reste.
 */
import { useState } from 'react';
import { PREVIEW_TRUNCATED_PREFIX } from '../../../core/contracts/api/documents';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';

function PreviewModal({ documentId, versionId, version, onClose }: { documentId: string; versionId: string; version: number; onClose: () => void }) {
  const preview = useQuery(() => call('documents.previewFile', { documentId, versionId }), [documentId, versionId]);
  return (
    <Modal title={`Aperçu du texte — version ${version}`} onClose={onClose} wide footer={<Button onClick={onClose}>Fermer</Button>}>
      <p className="muted small">Texte seul (fidélité F1) : la mise en forme, les images et les pièces jointes ne sont pas montrées.</p>
      {preview.error && <ErrorBanner error={preview.error} />}
      {!preview.data && !preview.error && <Spinner />}
      {preview.data?.paragraphs[0]?.startsWith(PREVIEW_TRUNCATED_PREFIX) && (
        <p className="documents-preview-truncated" role="status">
          {preview.data.paragraphs[0]}
        </p>
      )}
      {preview.data && (
        <div className="documents-preview" data-preview-file={preview.data.fileName}>
          {preview.data.paragraphs.map((p, k) => (
            <p key={k}>{p || ' '}</p>
          ))}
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
