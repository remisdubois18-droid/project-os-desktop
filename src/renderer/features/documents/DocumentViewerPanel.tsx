/**
 * Panneau « Visionneuse » de la page d'un document (B1-VISIONNEUSE-DOCUMENTS ; UC-26, UC-27, UC-30 ; D-59) : demande à
 * `documents.viewVersion` les octets à afficher (PDF ou image tels quels ; texte, classeur, présentation et dessin
 * convertis par LibreOffice, facultatif) et les montre avec la visionneuse commune. Chaque échec donne une phrase claire
 * et la suite possible ; jamais de repli silencieux. Un résultat tardif d'une autre version ou d'un autre document est
 * ignoré (jeton) ; le parent change la clé du panneau à chaque version ou document.
 */
import { useEffect, useRef, useState } from 'react';
import { viewKindOf } from '../../../core/documents/view-formats';
import type { ApiResult } from '../../../core/contracts/api';
import { call } from '../../api/client';
import { Button } from '../../components/ui';
import { ViewerContentView, ViewerFrame } from '../../components/viewer/DocumentViewer';
import { helpNeeded, LibreOfficeHelp, type HelpNeeded } from '../../components/viewer/LibreOfficeHelp';
import { PlacedComments, type LeaveViewer, type PlacedCommentsAsk } from './PlacedComments';
import { isPresentationName, savedVersionNote, TEXT_PREVIEW_HINT, VIEWER_WAIT, VIEWER_WAIT_CONVERTED, viewerTitle } from '../../components/viewer/viewer-text';

type View = ApiResult<'documents.viewVersion'>;

type State = { kind: 'loading' } | { kind: 'ready'; view: View } | { kind: 'error'; message: string; help?: HelpNeeded };

export function DocumentViewerPanel({
  documentId,
  versionId,
  version,
  fileName,
  title,
  savedOnly,
  comments,
  leave,
  onClose,
  onOpenInEditor,
}: {
  documentId: string;
  versionId: string;
  version: number;
  fileName: string;
  /** Nom montré dans le titre (titre du document). */
  title: string;
  /** La copie de travail a des modifications non enregistrées : la visionneuse montre la version enregistrée. */
  savedOnly: boolean;
  /** Commentaires posés sur la page (D-727) : un PDF ou une image montrés tels quels, jamais une page convertie. */
  comments: PlacedCommentsAsk;
  leave: LeaveViewer;
  onClose: () => void;
  /** Ouvre la version dans l'éditeur du poste (avertissement des macros compris : celui de la page du document). */
  onOpenInEditor: () => void;
}) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const token = useRef(0);
  const [reload, setReload] = useState(0);
  const converted = viewKindOf(fileName) === 'converted';
  // « Aperçu du texte » n'existe que pour les fichiers qui ont du texte à lire : ni un PDF ni une image n'en ont.
  const textHint = viewKindOf(fileName) !== 'pdf' && viewKindOf(fileName) !== 'image';

  useEffect(() => {
    const mine = ++token.current;
    setState({ kind: 'loading' });
    call('documents.viewVersion', { documentId, versionId }).then(
      (view) => {
        if (mine === token.current) setState({ kind: 'ready', view });
      },
      (e: unknown) => {
        if (mine === token.current) setState({ kind: 'error', message: e instanceof Error ? e.message : String(e), help: helpNeeded(e) });
      },
    );
    return () => {
      token.current++;
    };
  }, [documentId, versionId, reload]);

  const fail = (message: string) => setState((s) => (s.kind === 'ready' ? { kind: 'error', message } : s));

  return (
    <ViewerFrame title={viewerTitle(title, version)} onClose={onClose}>
      {savedOnly && (
        <p className="small muted viewer-note" role="note" data-viewer-saved-note>
          {savedVersionNote(version)}
        </p>
      )}
      {state.kind === 'loading' && (
        <div role="status" aria-live="polite" data-viewer-loading>
          <p>{VIEWER_WAIT}</p>
          {converted && <p className="small muted">{VIEWER_WAIT_CONVERTED}</p>}
        </div>
      )}
      {state.kind === 'error' && state.help && <LibreOfficeHelp state={state.help.state} family={state.help.family} onFound={() => setReload((n) => n + 1)} onOpenInEditor={onOpenInEditor} />}
      {state.kind === 'error' && !state.help && (
        <div className="banner banner-error viewer-error" role="alert" data-viewer-error>
          <p>{state.message}</p>
          {textHint && !state.message.includes('Aperçu du texte') && <p className="small">{TEXT_PREVIEW_HINT}</p>}
          <div>
            <Button size="sm" onClick={onOpenInEditor}>
              Ouvrir dans l’éditeur du poste
            </Button>
          </div>
        </div>
      )}
      {state.kind === 'ready' && !state.view.converted && <PlacedComments documentId={documentId} versionId={versionId} content={state.view} title={title} ask={comments} leave={leave} onError={fail} />}
      {state.kind === 'ready' && state.view.converted && <ViewerContentView content={state.view} presentation={isPresentationName(fileName)} alt={title} onError={fail} />}
    </ViewerFrame>
  );
}
