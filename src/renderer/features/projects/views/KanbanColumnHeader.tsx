/**
 * En-tête d'une colonne du tableau Kanban (D2a, extrait de `KanbanView.tsx`) : le nom de la colonne et le nombre de ses
 * cartes. Balisage et accroches identiques à ceux de D1A et D1B (`.kanban-col-header`, `.count`). Quand un filtre masque des
 * cartes de la colonne, le nombre devient « 2 sur 5 » (cartes affichées sur cartes de la colonne). Quand la colonne porte une
 * limite de cartes, l'en-tête **écrit** son état (« 3 cartes sur 5 », « 5 cartes sur 5 : limite atteinte », « 6 cartes sur 5 :
 * limite dépassée ») avec un contour, jamais la couleur seule ; la limite compte les cartes réelles, filtre ignoré.
 */
import { limitHeader, limitState } from '../../../../core/domain/board-limits';
import { Button } from '../../../components/ui';
import { columnCount } from './kanban-filter-messages';
import { LIMIT_BUTTON, LIMIT_CREATE_FIRST, limitButtonName, shownAndLimit } from './kanban-limit-messages';
import './kanban-limit.css';

export interface KanbanColumnHeaderProps {
  label: string;
  /** Cartes affichées. */
  count: number;
  /** Cartes de la colonne ; absent ou égal à `count` : le nombre seul. */
  total?: number;
  /** Limite de cartes de la colonne ; `null` ou absent : aucune. */
  limit?: number | null;
  /** Ouvre la fenêtre de réglage de la limite ; absent sans le droit, en lecture seule ou pour la colonne provisoire. */
  onLimit?: () => void;
  /** Colonne provisoire d'un tableau libre sans colonne : la phrase « Créez d'abord une colonne » remplace le bouton. */
  provisional?: boolean;
}

export function KanbanColumnHeader({ label, count, total, limit = null, onLimit, provisional = false }: KanbanColumnHeaderProps) {
  const real = total ?? count;
  const filtered = real !== count;
  const state = limit === null ? null : limitState(real, limit);
  const text = limit !== null ? (filtered ? shownAndLimit(count, limitHeader(real, limit)) : limitHeader(real, limit)) : filtered ? columnCount(count, real) : count;
  return (
    <>
      <header className="kanban-col-header">
        <span>{label}</span>
        <span className="count" {...(state ? { 'data-limit-state': state } : {})}>
          {text}
        </span>
      </header>
      {(onLimit || provisional) && (
        <div className="kanban-limit-line small">
          {provisional ? (
            <span className="muted" data-testid="kanban-limit-first">
              {LIMIT_CREATE_FIRST}
            </span>
          ) : (
            <Button size="sm" variant="ghost" data-testid="kanban-limit-open" aria-label={limitButtonName(label)} onClick={onLimit}>
              {LIMIT_BUTTON}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
