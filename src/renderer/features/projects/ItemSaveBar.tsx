/**
 * Pied de la fiche d'un élément existant (D-478, ERG-07) : la phrase qui dit où en est l'enregistrement, « Réessayer » après un échec, et
 * « Annuler la dernière modification ». La phrase visible change à chaque champ ; seule la zone lue par les lecteurs d'écran est une
 * annonce, et elle ne répète pas chaque enregistrement réussi (`nextAnnouncement`).
 */
import { useEffect, useState } from 'react';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { Button } from '../../components/ui';
import type { AutosaveSnapshot } from './item-autosave';
import { NOTHING_ANNOUNCED, SAVE_RETRY, UNDO_LABEL, nextAnnouncement, saveState } from './item-save-text';
import './item-save.css';

export function ItemSaveBar({ snapshot, type, onRetry, onUndo }: { snapshot: AutosaveSnapshot; type: ObjectTypeDef; onRetry: () => void; onUndo: () => void }) {
  const state = saveState(snapshot, type);
  const [told, setTold] = useState(NOTHING_ANNOUNCED);
  useEffect(() => setTold((t) => nextAnnouncement(t, { kind: state.kind, text: state.text })), [state.kind, state.text]);
  const stuck = state.kind === 'blocked' || state.kind === 'failed';
  return (
    <>
      <span className={`small footer-left item-save-state ${stuck ? 'item-save-stuck' : 'muted'}`} data-autosave data-testid="item-save-state" data-save-state={state.kind}>
        {state.text}
      </span>
      <span className="sr-only" role="status" aria-live="polite" data-testid="item-save-live">
        {told.text}
      </span>
      {state.kind === 'failed' && <Button onClick={onRetry}>{SAVE_RETRY}</Button>}
      <Button onClick={onUndo} disabled={!snapshot.canUndo}>
        {UNDO_LABEL}
      </Button>
    </>
  );
}
