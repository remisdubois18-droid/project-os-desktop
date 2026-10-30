/**
 * Ligne du tableau (D1B, K-LIBRE, UC-16) : dit que les colonnes sont à la personne, avec un « Pourquoi ? » dépliable et le bouton
 * « Colonnes » pour qui peut les régler. Une seule ligne pour tous les tableaux, quelle que soit la méthode du projet ; seul le
 * « Pourquoi ? » diffère, selon que les cartes ont des étapes (le tableau range, il ne fait jamais avancer le projet, D-66) ou non.
 * Aucun bouton ne change la nature d'un tableau.
 */
import { useId, useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui';
import { COLUMNS_BUTTON, LIMITED_FREE, LIMITED_STEPS, MODE_LINE, MODE_STEPS_WHY, WHY_BUTTON, modeFreeWhy } from './kanban-columns-messages';

export interface KanbanModeNoteProps {
  /** Les cartes de ce tableau ont des étapes (la méthode en fixe pour leur type). */
  steps: boolean;
  /** Nom de la méthode du projet. */
  methodName: string;
  /** Repli en lecture seule (lecture limitée, copie partielle) : l'organisation du tableau n'est pas montrée. */
  limited: boolean;
  /** Le compte peut régler les colonnes et le projet est actif : le bouton « Colonnes » est proposé. */
  canArrange: boolean;
  onOpenColumns: () => void;
  /** Menu du tableau (TL2), à côté du bouton « Colonnes » tant que celui-ci existe ; absent : rien de plus. */
  menu?: ReactNode;
  /** Pour l'essai de rendu statique : l'explication est ouverte d'emblée. */
  defaultWhyOpen?: boolean;
}

export function KanbanModeNote({ steps, methodName, limited, canArrange, onOpenColumns, menu, defaultWhyOpen = false }: KanbanModeNoteProps) {
  const [open, setOpen] = useState(defaultWhyOpen);
  const whyId = useId();
  return (
    <div className="kanban-mode" data-board-mode="free">
      <div className="kanban-mode-row">
        <span className="kanban-mode-line small" data-testid="kanban-mode-line">
          {MODE_LINE}
        </span>
        <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={whyId} data-testid="kanban-why" onClick={() => setOpen((v) => !v)}>
          {WHY_BUTTON}
        </Button>
        {canArrange && (
          <Button size="sm" data-testid="kanban-columns-open" onClick={onOpenColumns}>
            {COLUMNS_BUTTON}
          </Button>
        )}
        {menu}
      </div>
      {open && (
        <p id={whyId} className="kanban-mode-why small muted" data-testid="kanban-mode-why">
          {steps ? MODE_STEPS_WHY : modeFreeWhy(methodName)}
        </p>
      )}
      {limited && (
        <p className="kanban-mode-limited small muted" data-testid="kanban-limited">
          {steps ? LIMITED_STEPS : LIMITED_FREE}
        </p>
      )}
    </div>
  );
}
