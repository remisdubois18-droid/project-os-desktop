/**
 * Ligne du tableau (D1B, K-LIBRE, UC-16 ; allégée par C6, audit du 18/12/2026, PIL-10 et GES-09) : une seule phrase dit ce que fait
 * un déplacement, avec un « Pourquoi ? » dépliable et le menu du tableau (TL2). Rien d'autre : le choix « Déplacer une carte change
 * son statut » (l3-6, D-293 Q28) se règle par une entrée du menu du tableau, plus par un bouton « Changer… » sur la ligne.
 *
 * Phrase : pour un tableau à statuts communs dont au moins une colonne porte un statut, le choix du chef de projet (« Oui » ou
 * « Non ») ; sinon, « Déplacer une carte la range, sans changer son statut ». Le « Pourquoi ? » suit la même règle, et dit en plus,
 * pour qui peut régler le choix, qu'aucune colonne ne porte de statut. `data-board-mode` reste `free` (lu par des essais) ;
 * `data-status-follow` dit le mode.
 */
import { useId, useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui';
import { LIMITED_FREE, LIMITED_STEPS, MODE_LINE, MODE_STEPS_WHY, WHY_BUTTON, modeFreeWhy } from './kanban-columns-messages';
import { FOLLOW_LINE_NO, FOLLOW_LINE_YES, MODE_FOLLOW_WHY, NO_STATUS_COLUMN_WHY } from './kanban-status-messages';
import type { FollowMode } from './use-status-follow';
import './kanban-status.css';

/** l3-6 : le choix du chef de projet, pour un tableau à statuts communs. */
export interface KanbanFollowInfo {
  mode: FollowMode;
  /** Le choix se règle ici (droit, projet modifiable, hors copie) : l'entrée du menu du tableau est offerte. */
  canChange: boolean;
  /** Aucune colonne de ce tableau ne correspond à un statut : le « Pourquoi ? » le dit (seulement pour qui a le droit). */
  noStatusColumn: boolean;
}

export interface KanbanModeNoteProps {
  /** Les cartes de ce tableau ont des étapes (la méthode en fixe pour leur type). */
  steps: boolean;
  /** Nom de la méthode du projet. */
  methodName: string;
  /** Repli en lecture seule (lecture limitée, copie partielle) : l'organisation du tableau n'est pas montrée. */
  limited: boolean;
  /** Menu du tableau (TL2) ; absent : rien de plus. */
  menu?: ReactNode;
  /** Pour l'essai de rendu statique : l'explication est ouverte d'emblée. */
  defaultWhyOpen?: boolean;
  /** l3-6 : choix du chef de projet ; absent : tableau sans statuts communs (aucune ligne de choix). */
  follow?: KanbanFollowInfo;
}

export function KanbanModeNote({ steps, methodName, limited, menu, defaultWhyOpen = false, follow }: KanbanModeNoteProps) {
  const [open, setOpen] = useState(defaultWhyOpen);
  const whyId = useId();
  const following = follow && !follow.noStatusColumn ? follow : undefined;
  return (
    <div className="kanban-mode" data-board-mode="free" {...(follow ? { 'data-status-follow': follow.mode } : {})}>
      <div className="kanban-mode-row">
        {limited ? null : following ? (
          <span className="kanban-mode-line small" data-testid="kanban-status-line">
            {following.mode === 'oui' ? FOLLOW_LINE_YES : FOLLOW_LINE_NO}
          </span>
        ) : (
          <span className="kanban-mode-line small" data-testid="kanban-mode-line">
            {MODE_LINE}
          </span>
        )}
        <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={whyId} data-testid="kanban-why" onClick={() => setOpen((v) => !v)}>
          {WHY_BUTTON}
        </Button>
        {menu}
      </div>
      {open && (
        <p id={whyId} className="kanban-mode-why small muted" data-testid="kanban-mode-why">
          {following?.mode === 'oui' ? MODE_FOLLOW_WHY : steps ? MODE_STEPS_WHY : modeFreeWhy(methodName)}
          {follow?.noStatusColumn && follow.canChange ? ` ${NO_STATUS_COLUMN_WHY}` : null}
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
