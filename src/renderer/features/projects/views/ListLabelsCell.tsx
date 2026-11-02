/** Cellule « Étiquettes » de la Liste (T8, UC-16) : les pastilles de D2a, le nom toujours écrit ; rien pour un élément sans étiquette. */
import type { LabelRecord } from '../../../../core/domain/labels';
import { KanbanLabelChips } from './KanbanLabelChips';

export function ListLabelsCell({ labels }: { labels: readonly LabelRecord[] }) {
  return <td data-testid="list-labels-cell">{labels.length > 0 ? <KanbanLabelChips labels={labels} /> : null}</td>;
}
