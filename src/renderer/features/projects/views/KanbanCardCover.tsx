/** Couverture d'une carte (D-552) : un bandeau de couleur, ou une image jointe à la carte. */
import { CoverImage } from '../../../components/CoverImage';

export type CardCover = { color: string } | { fileId: string };

export function KanbanCardCover({ cover }: { cover: CardCover }) {
  return (
    <div className="kanban-cover" data-testid="kanban-cover" {...('color' in cover ? { 'data-cover-color': cover.color } : {})}>
      {'fileId' in cover && <CoverImage fileId={cover.fileId} />}
    </div>
  );
}
