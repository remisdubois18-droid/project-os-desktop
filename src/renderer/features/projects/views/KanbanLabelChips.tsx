/**
 * Pastilles d'étiquette d'une carte du tableau et bouton qui ouvre la fenêtre « Étiquettes » (D2a, UC-37). Le nom de
 * l'étiquette est toujours écrit sur la pastille ; la couleur (`data-label-color`, clé de la palette) ne porte jamais le sens
 * seule. Une clé inconnue s'affiche en gris.
 */
import type { LabelRecord } from '../../../../core/contracts/api/labels';
import { displayColor } from '../../../../core/domain/labels';
import { Sign } from '../../../components/icons';
import { Button } from '../../../components/ui';
import './kanban-labels.css';
import { LABELS_BUTTON, LABELS_BUTTON_EDIT, chipsGroupName, labelsButtonName } from './kanban-labels-messages';

/** Une pastille : le nom écrit, la couleur par sa clé. */
export function KanbanLabelChip({ label }: { label: Pick<LabelRecord, 'name' | 'color'> }) {
  return (
    <span className="kanban-label" data-label-color={displayColor(label.color)}>
      {label.name}
    </span>
  );
}

/** Pastilles d'une carte, dans l'ordre d'affichage ; rien pour une carte sans étiquette. */
export function KanbanLabelChips({ labels }: { labels: readonly LabelRecord[] }) {
  if (labels.length === 0) return null;
  return (
    <div className="kanban-labels" role="group" aria-label={chipsGroupName(labels.map((l) => l.name))} data-testid="kanban-labels">
      {labels.map((l) => (
        <KanbanLabelChip key={l.id} label={l} />
      ))}
    </div>
  );
}

export function KanbanLabelsButton({ itemRef, hasLabels, onClick }: { itemRef: string; hasLabels: boolean; onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" className="kanban-labels-open" title={hasLabels ? LABELS_BUTTON_EDIT : LABELS_BUTTON} aria-label={labelsButtonName(itemRef, hasLabels)} data-testid="kanban-labels-open" onClick={onClick}>
      <Sign kind="labels" />
      <span className="sr-only">{hasLabels ? LABELS_BUTTON_EDIT : LABELS_BUTTON}</span>
    </Button>
  );
}
