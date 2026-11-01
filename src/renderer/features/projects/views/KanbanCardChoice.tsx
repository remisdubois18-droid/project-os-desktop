/**
 * Case de choix d'une carte (T5a, UC-16) : une case native, nom accessible « Choisir C-12 : titre entier ». Elle n'existe que dans le
 * mode « Choisir des cartes » ; hors du mode la carte garde sa hauteur d'avant (colonne de 154 px). Position absolue dans le coin de
 * la carte : elle ne change pas la mise en page.
 */
import { cardChoiceName } from './kanban-select-messages';

export function KanbanCardChoice({ itemRef, title, checked, onChange }: { itemRef: string; title: string; checked: boolean; onChange: () => void }) {
  return (
    <input type="checkbox" className="kanban-card-choice" aria-label={cardChoiceName(itemRef, title)} checked={checked} onChange={onChange} data-testid="kanban-card-choice" />
  );
}
