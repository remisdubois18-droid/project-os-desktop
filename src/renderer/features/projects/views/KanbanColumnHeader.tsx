/**
 * En-tête d'une colonne du tableau Kanban (D2a, extrait de `KanbanView.tsx` sans changement de comportement) : le nom de la
 * colonne et le nombre de ses cartes. Balisage et accroches identiques à ceux de D1A et D1B (`.kanban-col-header`, `.count`).
 */
export interface KanbanColumnHeaderProps {
  label: string;
  count: number;
}

export function KanbanColumnHeader({ label, count }: KanbanColumnHeaderProps) {
  return (
    <header className="kanban-col-header">
      <span>{label}</span>
      <span className="count">{count}</span>
    </header>
  );
}
