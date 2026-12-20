/**
 * Aperçu simple d'un document reçu (FIC-03, audit du 18/12/2026, chantier S2) : sans LibreOffice, un document « venu
 * d'Internet » n'est jamais confié à Word, Excel ou PowerPoint en arrière-plan (hors de leur mode protégé). La visionneuse
 * montre alors son texte, lu par Project OS lui-même (`documents.previewFile`), et propose de l'ouvrir dans l'éditeur du
 * poste, qui l'ouvre en mode protégé (marque posée à l'ouverture), ou d'installer LibreOffice.
 */
import { useQuery } from '../../api/hooks';
import { call } from '../../api/client';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { LibreOfficeSteps } from '../../components/viewer/LibreOfficeHelp';
import { RECEIVED_SIMPLE_EMPTY, RECEIVED_SIMPLE_TITLE, RECEIVED_SIMPLE_WHY } from '../../components/viewer/viewer-text';

export function ReceivedSimpleView({
  documentId,
  versionId,
  onOpenInEditor,
  onRecheck,
}: {
  documentId: string;
  versionId: string;
  onOpenInEditor: () => void;
  /** LibreOffice installé entre-temps : la visionneuse refait l'aperçu fidèle. */
  onRecheck: () => void;
}) {
  const preview = useQuery(() => call('documents.previewFile', { documentId, versionId }), [documentId, versionId]);
  const paragraphs = preview.data?.paragraphs ?? [];
  return (
    <section className="viewer-received" aria-label="Aperçu simple" data-viewer-received>
      <div className="banner banner-warning" role="note">
        <h4>{RECEIVED_SIMPLE_TITLE}</h4>
        <p>{RECEIVED_SIMPLE_WHY}</p>
        <div className="viewer-help-actions">
          <Button size="sm" onClick={onOpenInEditor}>
            Ouvrir dans l’éditeur du poste
          </Button>
          <Button size="sm" onClick={onRecheck}>
            Vérifier de nouveau
          </Button>
        </div>
        <details>
          <summary>Installer LibreOffice pour voir ce document tel quel</summary>
          <LibreOfficeSteps />
        </details>
      </div>
      {preview.error && <ErrorBanner error={preview.error} />}
      {!preview.data && !preview.error && <Spinner />}
      {preview.data && (
        <div className="documents-preview" data-received-text>
          {paragraphs.length === 0 ? <p className="muted">{RECEIVED_SIMPLE_EMPTY}</p> : paragraphs.map((p, k) => <p key={k}>{p || ' '}</p>)}
        </div>
      )}
    </section>
  );
}
