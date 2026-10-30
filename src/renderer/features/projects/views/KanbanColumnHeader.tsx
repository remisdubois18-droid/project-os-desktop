/**
 * En-tête d'une colonne du tableau Kanban (D2a, extrait de `KanbanView.tsx`) : le nom de la colonne et le nombre de ses
 * cartes. Balisage et accroches identiques à ceux de D1A et D1B (`.kanban-col-header`, `.count`). Quand un filtre masque des
 * cartes de la colonne, le nombre devient « 2 sur 5 » (cartes affichées sur cartes de la colonne). Quand la colonne porte une
 * limite de cartes, l'en-tête **écrit** son état (« 3 cartes sur 5 », « 5 cartes sur 5 : limite atteinte », « 6 cartes sur 5 :
 * limite dépassée ») avec un contour, jamais la couleur seule ; la limite compte les cartes réelles, filtre ignoré.
 */
import type { ReactNode } from 'react';
import { columnDoneNote } from '../../../../core/domain/board-done';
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
  /** Cartes terminées de la colonne (D3), filtre ignoré : elles ne comptent pas dans la limite ; absent ou zéro : rien de plus. */
  done?: number;
  /** Colonne provisoire d'un tableau libre sans colonne : la phrase « Créez d'abord une colonne » remplace le bouton. */
  provisional?: boolean;
  /** Titre à la place du simple nom (TL2 : le bouton qui renomme sur place) ; il reste dans le premier `span` de l'en-tête. */
  title?: ReactNode;
  /** Menu de la colonne (TL2) ; absent : rien de plus, le balisage reste celui d'avant. */
  menu?: ReactNode;
}

export function KanbanColumnHeader({ label, count, total, limit = null, onLimit, provisional = false, done = 0, title, menu }: KanbanColumnHeaderProps) {
  const real = total ?? count;
  const filtered = real !== count;
  // La limite compte les cartes réelles de la colonne, filtre ignoré, **terminées exclues** (D3).
  const counted = real - done;
  const state = limit === null ? null : limitState(counted, limit);
  const note = columnDoneNote(done);
  const plain = filtered ? columnCount(count, real) : String(count);
  const text = limit !== null ? (filtered ? shownAndLimit(count, limitHeader(counted, limit, done)) : limitHeader(counted, limit, done)) : note ? `${plain} (${note})` : filtered ? columnCount(count, real) : count;
  return (
    <>
      <header className="kanban-col-header">
        <span>{title ?? label}</span>
        <span className="count" {...(state ? { 'data-limit-state': state } : {})}>
          {text}
        </span>
        {menu}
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
