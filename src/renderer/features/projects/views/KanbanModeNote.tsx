/**
 * Ligne du mode du tableau (D1B, UC-16) : dit si les colonnes sont celles de la méthode (réglables pour ce projet) ou libres,
 * avec un « Pourquoi ? » dépliable, le bouton « Colonnes » pour qui peut régler, et la ligne des colonnes masquées. Aucun
 * bouton ne fait passer un tableau d'un mode à l'autre : le mode est celui de la méthode.
 */
import { useId, useState } from 'react';
import { Button } from '../../../components/ui';
import {
  COLUMNS_BUTTON,
  HIDDEN_SHOW,
  LIMITED_FIXED,
  LIMITED_FREE,
  MODE_FIXED_WHY,
  MODE_FREE_LINE,
  WHY_BUTTON,
  hiddenLine,
  modeFixedLine,
  modeFreeWhy,
} from './kanban-columns-messages';

export interface KanbanModeNoteProps {
  mode: 'fixed' | 'free';
  /** Nom de la méthode du projet. */
  methodName: string;
  /** Lecture limitée : les réglages de ce tableau ne sont pas montrés. */
  limited: boolean;
  /** Colonnes masquées et cartes qu'elles contiennent (mode fixe). */
  hidden: { columns: number; cards: number };
  /** Le compte peut régler les colonnes et le projet est actif : le bouton « Colonnes » est proposé. */
  canArrange: boolean;
  onOpenColumns: () => void;
  /** Pour l'essai de rendu statique : l'explication est ouverte d'emblée. */
  defaultWhyOpen?: boolean;
}

export function KanbanModeNote({ mode, methodName, limited, hidden, canArrange, onOpenColumns, defaultWhyOpen = false }: KanbanModeNoteProps) {
  const [open, setOpen] = useState(defaultWhyOpen);
  const whyId = useId();
  const line = mode === 'fixed' ? modeFixedLine(methodName) : MODE_FREE_LINE;
  return (
    <div className="kanban-mode" data-board-mode={mode}>
      <div className="kanban-mode-row">
        <span className="kanban-mode-line small" data-testid="kanban-mode-line">
          {line}
        </span>
        <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={whyId} data-testid="kanban-why" onClick={() => setOpen((v) => !v)}>
          {WHY_BUTTON}
        </Button>
        {canArrange && (
          <Button size="sm" data-testid="kanban-columns-open" onClick={onOpenColumns}>
            {COLUMNS_BUTTON}
          </Button>
        )}
      </div>
      {open && (
        <p id={whyId} className="kanban-mode-why small muted" data-testid="kanban-mode-why">
          {mode === 'fixed' ? MODE_FIXED_WHY : modeFreeWhy(methodName)}
        </p>
      )}
      {limited && (
        <p className="kanban-mode-limited small muted" data-testid="kanban-limited">
          {mode === 'fixed' ? LIMITED_FIXED : LIMITED_FREE}
        </p>
      )}
      {hidden.columns > 0 && (
        <p className="kanban-hidden-line small" data-testid="kanban-hidden-line">
          {hiddenLine(hidden.columns, hidden.cards)}
          {canArrange && (
            <>
              {' · '}
              <Button size="sm" variant="ghost" data-testid="kanban-hidden-show" onClick={onOpenColumns}>
                {HIDDEN_SHOW}
              </Button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
