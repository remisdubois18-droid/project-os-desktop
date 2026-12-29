/** Vues enregistrées d'une liste, à choisir d'un clic au-dessus d'elle (D-921) : colonnes, regroupement, tri et filtre. */
import type { ListDisplay } from '../../../../core/ui/layout';
import '../views/kanban-look.css';
import { isShownView, type SavedViews } from './list-views';

export interface ListViewsRowProps {
  saved: SavedViews;
  /** Ce que l'écran montre : colonnes affichées et filtre en cours, sous la forme qu'une vue garde. */
  display: ListDisplay;
  columns: readonly string[];
  stored: Pick<ListDisplay, 'filter' | 'project'>;
  onApply: (display: ListDisplay) => void;
}

export function ListViewsRow({ saved, display, columns, stored, onApply }: ListViewsRowProps) {
  if (saved.length === 0) return null;
  const shown: ListDisplay = { ...display, columns: [...columns], ...stored };
  return (
    <div className="kanban-views" role="group" aria-label="Vues enregistrées" data-testid="list-views">
      {saved.map((v) => (
        <button key={v.name} type="button" aria-pressed={isShownView(v.display, shown)} onClick={() => onApply(v.display)}>
          {v.name}
        </button>
      ))}
    </div>
  );
}
