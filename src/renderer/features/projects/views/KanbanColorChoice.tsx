/** Choix d'une couleur nommée de la palette des étiquettes ; `none` : le nom du choix « sans couleur », absent s'il en faut une. */
import { LABEL_COLORS, type LabelColorKey } from '../../../../core/domain/labels';
import { COLOR_GROUP } from './kanban-labels-messages';
import './kanban-labels.css';

export function KanbanColorChoice({ name, value, none, onChange }: { name: string; value: string | null; none?: string; onChange: (key: LabelColorKey | null) => void }) {
  return (
    <fieldset className="kanban-labels-colors">
      <legend>{COLOR_GROUP}</legend>
      {none !== undefined && (
        <label className="kanban-labels-color">
          <input type="radio" name={name} value="" checked={value === null} onChange={() => onChange(null)} />
          {none}
        </label>
      )}
      {LABEL_COLORS.map((c) => (
        <label key={c.key} className="kanban-labels-color">
          <input type="radio" name={name} value={c.key} checked={value === c.key} onChange={() => onChange(c.key)} />
          <span className="kanban-label" data-label-color={c.key}>
            {c.name}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
