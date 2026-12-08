/**
 * Fenêtre « Changer… » du choix (tranche l3-6, D-293 Q28), ouverte depuis la ligne du tableau : les deux réponses, chacune avec son
 * aperçu (cartes qui changeraient de colonne), et ce que les gestes groupés font. Le focus revient au bouton à la fermeture (`Modal`).
 */
import { useId, useState } from 'react';
import { Button, Modal } from '../../../components/ui';
import './kanban-status.css';
import { ANSWER_NO, ANSWER_YES, DIALOG_CANCEL, DIALOG_GROUPED, DIALOG_SAVE, DIALOG_TITLE, previewNo, previewYes } from './kanban-status-messages';

export interface KanbanStatusDialogProps {
  /** Choix en place ; `null` : pas encore répondu. Les aperçus sont calculés depuis ce choix (`switchPreview`). */
  current: boolean | null;
  previewYes: readonly string[];
  previewNo: readonly string[];
  busy: boolean;
  error: string | null;
  onConfirm: (follows: boolean) => void;
  onClose: () => void;
}

export function KanbanStatusDialog({ current, previewYes: yes, previewNo: no, busy, error, onConfirm, onClose }: KanbanStatusDialogProps) {
  const [value, setValue] = useState<boolean>(current ?? false);
  const name = useId();
  return (
    <Modal
      title={DIALOG_TITLE}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{DIALOG_CANCEL}</Button>
          <Button variant="primary" disabled={busy} data-testid="kanban-status-save" onClick={() => onConfirm(value)}>
            {DIALOG_SAVE}
          </Button>
        </>
      }
    >
      <fieldset className="kanban-status-choices">
        <legend className="sr-only">{DIALOG_TITLE}</legend>
        <label className="kanban-status-choice">
          <input type="radio" name={name} checked={value} data-testid="kanban-status-choice-yes" onChange={() => setValue(true)} /> {ANSWER_YES}
          <span className="small muted kanban-status-preview">{previewYes(yes)}</span>
        </label>
        <label className="kanban-status-choice">
          <input type="radio" name={name} checked={!value} data-testid="kanban-status-choice-no" onChange={() => setValue(false)} /> {ANSWER_NO}
          <span className="small muted kanban-status-preview">{previewNo(no)}</span>
        </label>
      </fieldset>
      <p className="small muted">{DIALOG_GROUPED}</p>
      {error && (
        <p className="small kanban-status-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
