/**
 * Fenêtre « Trier la colonne » (T6b, UC-16, UC-37). Affichage pur : l'écran du tableau lit la colonne, calcule l'ordre (`board-sort.ts`)
 * et appelle l'API. Quatre choix (boutons radio), « Trier » et « Annuler » ; le focus initial est le premier choix ; Échap ferme et le
 * tableau rend le focus à « Menu ». Un critère sans objet (aucune échéance) est inactif **avec sa raison dite**. La phrase du filtre
 * ignoré n'est dite que quand un filtre est actif. Rien n'est écrit tant qu'on ne choisit pas « Trier ».
 */
import { useState } from 'react';
import { SORT_CRITERIA, criterionUsable, type SortCard, type SortKind } from '../../../../core/domain/board-sort';
import { Sign } from '../../../components/icons';
import { Button, Modal } from '../../../components/ui';
import { SORT_AFTER, SORT_ARCHIVED_STAY, SORT_CANCEL, SORT_CONDITION_IGNORED, SORT_FIELD, SORT_FILTER_IGNORED, SORT_LABEL, SORT_NO_DUE, SORT_SUBMIT, sortTitle } from './kanban-sort-messages';
import './kanban-sort.css';

export interface KanbanSortDialogProps {
  label: string;
  /** Cartes de la colonne (filtre ignoré) : seul `due` sert ici, à dire si l'échéance a un sens. */
  cards: readonly SortCard[];
  filtering: boolean;
  /** C'est la condition de la vue qui en cache, pas un filtre (D-597). */
  byView?: boolean;
  busy: boolean;
  error?: string | null;
  onConfirm: (kind: SortKind) => void;
  onClose: () => void;
}

export function KanbanSortDialog({ label, cards, filtering, byView = false, busy, error, onConfirm, onClose }: KanbanSortDialogProps) {
  const first = SORT_CRITERIA.find((k) => criterionUsable(cards, k))!;
  const [kind, setKind] = useState<SortKind>(first);
  return (
    <Modal
      title={sortTitle(label)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{SORT_CANCEL}</Button>
          <Button variant="primary" onClick={() => onConfirm(kind)} {...(busy ? { 'aria-busy': true } : {})} data-testid="kanban-sort-submit">
            {SORT_SUBMIT}
          </Button>
        </>
      }
    >
      <fieldset className="kanban-sort-choices" data-testid="kanban-sort-choices">
        <legend>{SORT_FIELD}</legend>
        {SORT_CRITERIA.map((k) => {
          const usable = criterionUsable(cards, k);
          return (
            <label key={k} className="kanban-sort-choice">
              <input
                type="radio"
                name="kanban-sort-kind"
                value={k}
                checked={kind === k}
                disabled={!usable}
                {...(!usable ? { 'aria-describedby': 'kanban-sort-why' } : {})}
                {...(k === first ? { 'data-autofocus': '' } : {})}
                data-testid={`kanban-sort-${k}`}
                onChange={() => setKind(k)}
              />{' '}
              {SORT_LABEL[k]}
            </label>
          );
        })}
      </fieldset>
      {!criterionUsable(cards, 'due') && (
        <p id="kanban-sort-why" className="small muted" data-testid="kanban-sort-why">
          {SORT_NO_DUE}
        </p>
      )}
      {filtering && (
        <p className="small muted" data-testid="kanban-sort-filter-note">
          {byView ? SORT_CONDITION_IGNORED : SORT_FILTER_IGNORED}
        </p>
      )}
      <p className="small muted">{SORT_ARCHIVED_STAY}</p>
      <p className="small muted">{SORT_AFTER}</p>
      {error && (
        <p className="kanban-quick-add-error small" role="alert" data-testid="kanban-sort-error">
          {error}
        </p>
      )}
    </Modal>
  );
}

/** Message qui suit un tri : la phrase, puis « Annuler » (région « status », atteignable au clavier). */
export function KanbanSortBar({ text, undoName, busy, onUndo, onClose, closeName, undoLabel }: { text: string; undoName: string; busy: boolean; onUndo: () => void; onClose: () => void; closeName: string; undoLabel: string }) {
  return (
    <div className="kanban-archive-bar" role="status" aria-live="polite" data-testid="kanban-sort-bar">
      <p>{text}</p>
      <Button size="sm" onClick={onUndo} aria-label={undoName} {...(busy ? { 'aria-busy': true } : {})} data-testid="kanban-sort-undo">
        {undoLabel}
      </Button>
      <Button size="sm" onClick={onClose} aria-label={closeName} data-testid="kanban-sort-bar-close">
        <Sign kind="no" />
      </Button>
    </div>
  );
}
