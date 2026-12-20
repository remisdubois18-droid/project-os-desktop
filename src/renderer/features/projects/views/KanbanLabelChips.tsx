/**
 * Pastilles d'étiquette d'une carte du tableau (D2a, UC-37 ; la fenêtre « Étiquettes » s'ouvre par le menu de la carte, C6). Le nom de
 * l'étiquette est toujours écrit sur la pastille ; la couleur (`data-label-color`, clé de la palette) ne porte jamais le sens
 * seule. Une clé inconnue s'affiche en gris.
 */
import type { LabelRecord } from '../../../../core/contracts/api/labels';
import { displayColor } from '../../../../core/domain/labels';
import './kanban-labels.css';
import { chipsGroupName } from './kanban-labels-messages';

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

