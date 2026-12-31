/**
 * Fenêtre de réglage de la limite de cartes d'une colonne (D2a, UC-37). Une limite signale, elle ne bloque jamais : la
 * fenêtre le dit. Rendue **une fois au niveau du tableau** ; le focus revient au bouton de l'en-tête à la fermeture (`Modal`).
 */
import { useState, type FormEvent } from 'react';
import type { BoardState } from '../../../../core/contracts/api/boards';
import { limitProblem } from '../../../../core/domain/board-limits';
import { call, toApiError } from '../../../api/client';
import { Button, FormField, Modal } from '../../../components/ui';
import './kanban-limit.css';
import { CONFIRM_CANCEL, CONFIRM_PLACE, CONFIRM_TITLE, LIMIT_CANCEL, LIMIT_FIELD, LIMIT_NOTE, LIMIT_REMOVE, LIMIT_SAVE, alreadyContains, limitClearInSheet, limitDialogTitle, limitFromSheet } from './kanban-limit-messages';

export interface KanbanLimitDialogProps {
  projectId: string;
  viewKey: string;
  /** Identifiant de la colonne du tableau. */
  columnKey: string;
  /** Nom affiché de la colonne. */
  label: string;
  /** Limite en place ; `null` : aucune. */
  current: number | null;
  /** Champ de la fiche du projet d'où vient la limite en place (D-1497) ; absent : elle est écrite sur la colonne. */
  from?: string | undefined;
  /** Cartes de la colonne (filtre ignoré). */
  cards: number;
  /** Cartes terminées de la colonne, qui ne comptent pas dans la limite (D3) : la phrase le dit quand il y en a. */
  notCounted?: number;
  onClose: () => void;
  /** État du tableau rendu par l'appel : le tableau l'adopte sans attendre la relecture. */
  onState: (state: BoardState) => void;
}

export function KanbanLimitDialog({ projectId, viewKey, columnKey, label, current, from, cards, notCounted, onClose, onState }: KanbanLimitDialogProps) {
  const [value, setValue] = useState(current === null ? '' : String(current));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const typed = value.trim() === '' ? null : Number(value.trim());
  const note = typed !== null && limitProblem(typed) === null ? alreadyContains(cards, typed, notCounted ?? 0) : null;

  const save = async (limit: number | null) => {
    if (busy) return;
    if (limit !== null) {
      const problem = limitProblem(limit);
      if (problem) {
        setError(problem);
        return;
      }
    } else if (from !== undefined) {
      setError(limitClearInSheet(from));
      return;
    }
    if (from !== undefined && limit === current) return onClose();
    setBusy(true);
    setError('');
    try {
      onState(await call('board.setLimit', { projectId, viewKey, columnKey, limit }));
      onClose();
    } catch (e) {
      const err = toApiError(e);
      setError(err.reasons?.[0] ?? err.message);
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save(typed);
  };

  return (
    <Modal
      title={limitDialogTitle(label)}
      onClose={onClose}
      footer={
        <>
          {current !== null && from === undefined && (
            <Button variant="danger" disabled={busy} data-testid="kanban-limit-remove" onClick={() => void save(null)}>
              {LIMIT_REMOVE}
            </Button>
          )}
          <Button onClick={onClose}>{LIMIT_CANCEL}</Button>
          <Button variant="primary" disabled={busy} data-testid="kanban-limit-save" onClick={() => void save(typed)}>
            {LIMIT_SAVE}
          </Button>
        </>
      }
    >
      <form className="kanban-limit-form" onSubmit={submit}>
        <FormField label={LIMIT_FIELD} htmlFor="kanban-limit-field">
          <input id="kanban-limit-field" type="number" inputMode="numeric" min={1} max={999} step={1} value={value} autoComplete="off" onChange={(e) => setValue(e.target.value)} />
        </FormField>
        <p className="small muted">{LIMIT_NOTE}</p>
        {from !== undefined && <p className="small">{limitFromSheet(from)}</p>}
        {note && (
          <p className="small" data-testid="kanban-limit-already">
            {note}
          </p>
        )}
        {error && (
          <p className="kanban-limit-error small" role="alert" data-testid="kanban-limit-error">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

/**
 * Confirmation avant d'ajouter une carte à une colonne déjà à sa limite ou au-delà (D2a, 7b). Une limite prévient, elle ne
 * bloque jamais : « Placer quand même » fait le geste, « Annuler » n'écrit rien. Le focus initial est sur « Annuler »
 * (le choix sans conséquence) ; la fenêtre est rendue au niveau du tableau, une seule à la fois.
 */
export function KanbanLimitConfirm({ sentence, onConfirm, onCancel }: { sentence: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal
      title={CONFIRM_TITLE}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>{CONFIRM_CANCEL}</Button>
          <Button variant="primary" data-testid="kanban-limit-place" onClick={onConfirm}>
            {CONFIRM_PLACE}
          </Button>
        </>
      }
    >
      <div className="kanban-limit-confirm" data-testid="kanban-limit-confirm">
        <p>{sentence}</p>
      </div>
    </Modal>
  );
}
