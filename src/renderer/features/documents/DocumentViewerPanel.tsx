/**
 * Panneau « Visionneuse » de la page d'un document (B1-VISIONNEUSE-DOCUMENTS ; UC-26, UC-27, UC-30 ; D-59) : demande à
 * `documents.viewVersion` les octets à afficher (PDF ou image tels quels ; texte, classeur, présentation et dessin
 * convertis par LibreOffice, facultatif) et les montre avec la visionneuse commune. Document reçu sans LibreOffice
 * (FIC-03) : aperçu simple, texte seul (`ReceivedSimpleView`). Chaque échec donne une phrase claire
 * et la suite possible ; jamais de repli silencieux. Un résultat tardif d'une autre version ou d'un autre document est
 * ignoré (jeton) ; le parent change la clé du panneau à chaque version ou document.
 */
import { useEffect, useRef, useState } from 'react';
import { viewKindOf } from '../../../core/documents/view-formats';
import type { ApiResult } from '../../../core/contracts/api';
import type { ConverterFamily } from '../../../core/contracts/api/documents';
import { ApiError, call } from '../../api/client';
import { Button } from '../../components/ui';
import { ViewerContentView, ViewerFrame } from '../../components/viewer/DocumentViewer';
import { LibreOfficeHelp } from '../../components/viewer/LibreOfficeHelp';
import { ReceivedSimpleView } from './ReceivedSimpleView';
import { isPresentationName, savedVersionNote, TEXT_PREVIEW_HINT, VIEWER_WAIT, VIEWER_WAIT_CONVERTED, viewerTitle } from '../../components/viewer/viewer-text';

type View = ApiResult<'documents.viewVersion'>;

/** LibreOffice absent ou incomplet : l'aide remplace le message (`details` du refus `UNSUPPORTED` du backend). */
interface HelpNeeded {
  state: 'absent' | 'incomplete';
  family: ConverterFamily;
}

type State = { kind: 'loading' } | { kind: 'ready'; view: View } | { kind: 'error'; message: string; help?: HelpNeeded } | { kind: 'received' };

/** FIC-03 : document reçu refusé à Office en arrière-plan (sans LibreOffice) : l'aperçu simple remplace l'aperçu fidèle. */
export function receivedRefusal(e: unknown): boolean {
  return e instanceof ApiError && e.code === 'UNSUPPORTED' && (e.details as { received?: unknown } | undefined)?.received === true;
}

function helpNeeded(e: unknown): HelpNeeded | undefined {
  if (!(e instanceof ApiError) || e.code !== 'UNSUPPORTED') return undefined;
  const d = e.details as { converter?: unknown; family?: unknown } | undefined;
  const family = d?.family;
  if ((d?.converter !== 'absent' && d?.converter !== 'incomplete') || (family !== 'text' && family !== 'spreadsheet' && family !== 'presentation' && family !== 'drawing')) return undefined;
  return { state: d.converter, family };
}

export function DocumentViewerPanel({
  documentId,
  versionId,
  version,
  fileName,
  title,
  savedOnly,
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
        if (mine !== token.current) return;
        if (receivedRefusal(e)) setState({ kind: 'received' });
        else setState({ kind: 'error', message: e instanceof Error ? e.message : String(e), help: helpNeeded(e) });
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
      {state.kind === 'received' && <ReceivedSimpleView documentId={documentId} versionId={versionId} onOpenInEditor={onOpenInEditor} onRecheck={() => setReload((n) => n + 1)} />}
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
      {state.kind === 'ready' && <ViewerContentView content={state.view} presentation={isPresentationName(fileName)} alt={title} onError={fail} />}
    </ViewerFrame>
  );
}
