/**
 * Ligne du tableau (D1B, K-LIBRE, UC-16) : dit que les colonnes sont à la personne, avec un « Pourquoi ? » dépliable et le menu du
 * tableau (TL2), qui porte « Colonnes… » pour qui peut les régler. Une seule ligne pour tous les tableaux, quelle que soit la méthode du projet ; seul le
 * « Pourquoi ? » diffère, selon que les cartes ont des étapes (le tableau range, il ne fait jamais avancer le projet, D-66) ou non.
 * Aucun bouton ne change la nature d'un tableau.
 *
 * l3-6 (D-293 Q28) : pour un tableau à statuts communs, une ligne de plus dit le choix du chef de projet (« Déplacer une carte change son
 * statut » ou non) avec « Changer… » pour qui peut le régler ; en « Oui », le « Pourquoi ? » prend un texte neuf. `data-board-mode`
 * reste `free` (lu par des essais) ; `data-status-follow` dit le mode.
 *
 * D1 (VIS-09, audit du 18/12/2026) : une seule ligne d'outils. Les phrases passent dans l'aide repliée (« Pourquoi ? ») : « Vos colonnes :
 * à votre idée. », le choix du chef de projet et « Changer… ». Seul reste sur la ligne, quand il vaut « Oui », l'avertissement
 * « Déplacer une carte change son statut » : il dit une conséquence du geste, et n'est plus voisin de la phrase qui semblait le contredire.
 */
import { useId, useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui';
import { LIMITED_FREE, LIMITED_STEPS, MODE_LINE, MODE_STEPS_WHY, WHY_BUTTON, modeFreeWhy } from './kanban-columns-messages';
import { CHANGE_BUTTON, FOLLOW_LINE_NO, FOLLOW_LINE_YES, MODE_FOLLOW_WHY, NO_STATUS_COLUMN_WHY } from './kanban-status-messages';
import type { FollowMode } from './use-status-follow';
import './kanban-status.css';

/** l3-6 : le choix du chef de projet, pour un tableau à statuts communs. */
export interface KanbanFollowInfo {
  mode: FollowMode;
  /** « Changer… » offert (droit, projet modifiable, hors copie). */
  canChange: boolean;
  /** Aucune colonne de ce tableau ne correspond à un statut : le « Pourquoi ? » le dit (seulement pour qui a le droit). */
  noStatusColumn: boolean;
  onChange: () => void;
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
  const followShown = follow !== undefined && !follow.noStatusColumn;
  return (
    <div className="kanban-mode" data-board-mode="free" {...(follow ? { 'data-status-follow': follow.mode } : {})}>
      <div className="kanban-mode-row">
        {followShown && follow.mode === 'oui' && <FollowLine follow={follow} />}
        <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={whyId} data-testid="kanban-why" onClick={() => setOpen((v) => !v)}>
          {WHY_BUTTON}
        </Button>
        {menu}
      </div>
      {open && (
        <div id={whyId} className="kanban-mode-help">
          <p className="kanban-mode-line small" data-testid="kanban-mode-line">
            {MODE_LINE}
          </p>
          {followShown && follow.mode !== 'oui' && <FollowLine follow={follow} />}
          {followShown && follow.canChange && (
            <Button size="sm" variant="ghost" data-testid="kanban-status-change" onClick={follow.onChange}>
              {CHANGE_BUTTON}
            </Button>
          )}
          <p className="kanban-mode-why small muted" data-testid="kanban-mode-why">
            {follow?.mode === 'oui' && !follow.noStatusColumn ? MODE_FOLLOW_WHY : steps ? MODE_STEPS_WHY : modeFreeWhy(methodName)}
            {follow?.noStatusColumn && follow.canChange ? ` ${NO_STATUS_COLUMN_WHY}` : null}
          </p>
        </div>
      )}
      {limited && (
        <p className="kanban-mode-limited small muted" data-testid="kanban-limited">
          {steps ? LIMITED_STEPS : LIMITED_FREE}
        </p>
      )}
    </div>
  );
}

/** l3-6 : phrase du choix du chef de projet (« Déplacer une carte change son statut » ou non). */
function FollowLine({ follow }: { follow: KanbanFollowInfo }) {
  return (
    <span className="kanban-status-follow small" data-testid="kanban-status-line">
      {follow.mode === 'oui' ? FOLLOW_LINE_YES : FOLLOW_LINE_NO}
    </span>
  );
}
