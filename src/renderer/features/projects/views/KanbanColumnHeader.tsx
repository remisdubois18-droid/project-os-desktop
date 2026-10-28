/**
 * En-tête d'une colonne du tableau Kanban (D2a, extrait de `KanbanView.tsx`) : le nom de la colonne et le nombre de ses
 * cartes. Balisage et accroches identiques à ceux de D1A et D1B (`.kanban-col-header`, `.count`). Quand un filtre masque des
 * cartes de la colonne, le nombre devient « 2 sur 5 » (cartes affichées sur cartes de la colonne).
 */
import { columnCount } from './kanban-filter-messages';

export interface KanbanColumnHeaderProps {
  label: string;
  /** Cartes affichées. */
  count: number;
  /** Cartes de la colonne ; absent ou égal à `count` : le nombre seul. */
  total?: number;
}

export function KanbanColumnHeader({ label, count, total }: KanbanColumnHeaderProps) {
  return (
    <header className="kanban-col-header">
      <span>{label}</span>
      <span className="count">{total !== undefined && total !== count ? columnCount(count, total) : count}</span>
    </header>
  );
}
