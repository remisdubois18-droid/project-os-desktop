/** Bas de la fiche projet (UXE-16) : où en est l'enregistrement, « Réessayer » après un échec, retour en arrière. Mêmes mots que la fiche d'une tâche. */
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui';
import { NOTHING_ANNOUNCED, SAVE_RETRY, UNDO_LABEL, nextAnnouncement, type SaveState } from './item-save-text';
import './sheet-save.css';

export function SheetSaveBar({ state, canUndo, onRetry, onUndo }: { state: SaveState; canUndo: boolean; onRetry: () => void; onUndo: () => void }) {
  const [told, setTold] = useState(NOTHING_ANNOUNCED);
  useEffect(() => setTold((t) => nextAnnouncement(t, { kind: state.kind, text: state.text })), [state.kind, state.text]);
  const stuck = state.kind === 'blocked' || state.kind === 'failed';
  return (
    <div className="sheet-save-bar">
      <span className={`small item-save-state ${stuck ? 'item-save-stuck' : 'muted'}`} data-testid="sheet-save-state" data-save-state={state.kind}>
        {state.text}
      </span>
      <span className="sr-only" role="status" aria-live="polite">
        {told.text}
      </span>
      {state.kind === 'failed' && (
        <Button size="sm" onClick={onRetry}>
          {SAVE_RETRY}
        </Button>
      )}
      {canUndo && (
        <Button size="sm" onClick={onUndo}>
          {UNDO_LABEL}
        </Button>
      )}
    </div>
  );
}
