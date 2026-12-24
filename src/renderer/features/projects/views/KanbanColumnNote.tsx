/** Sous le nom d'une colonne (D-551) : sa consigne, son total, et ce qui manque pour atteindre son minimum. Rien quand rien n'est réglé. */
import { plural } from '../../../components/text';
import { Sign } from '../../../components/icons';
import './kanban-look.css';

export interface ColumnLookNote {
  /** Couleur de la palette des étiquettes. */
  color?: string | undefined;
  note?: string | undefined;
  /** « Charge : 12 ». */
  total?: string | undefined;
  /** Cartes qui manquent pour atteindre le minimum. */
  missing?: number | undefined;
}

export const missingCards = (n: number): string => `Il manque ${plural(n, 'carte', 'cartes')}`;

export function KanbanColumnNote({ look }: { look: ColumnLookNote }) {
  if (!look.note && !look.total && !look.missing) return null;
  return (
    <div className="kanban-col-note small" data-testid="kanban-col-note">
      {look.total && <span className="kanban-col-total">{look.total}</span>}
      {look.missing ? (
        <span className="kanban-col-missing">
          <Sign kind="warning" />
          {missingCards(look.missing)}
        </span>
      ) : null}
      {look.note && <p>{look.note}</p>}
    </div>
  );
}
