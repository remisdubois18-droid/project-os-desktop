/** Choix de l'échelle du diagramme (D-440) : un niveau trop fin pour la durée montrée reste visible, sans se choisir. */
import { TIMELINE_SCALES, type TimelineScale } from '../../../../core/domain/timeline-scale';
import { SCALE_LABELS, SCALE_TOO_FINE } from '../views/timeline-messages';
import * as M from './gantt-messages';
import { ganttScaleAvailable } from './gantt-scale';

export function GanttScaleSelect({ value, days, onChange }: { value: TimelineScale; days: number; onChange: (next: TimelineScale) => void }) {
  return (
    <label className="small gantt-scale-choice" title={M.SCALE_LABEL}>
      <span className="sr-only">{M.SCALE_LABEL}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as TimelineScale)} data-testid="gantt-scale-select">
        {TIMELINE_SCALES.map((sc) => (
          <option key={sc} value={sc} disabled={!ganttScaleAvailable(sc, days)} title={ganttScaleAvailable(sc, days) ? undefined : SCALE_TOO_FINE}>
            {SCALE_LABELS[sc]}
            {ganttScaleAvailable(sc, days) ? '' : M.SCALE_TOO_FINE_SUFFIX}
          </option>
        ))}
      </select>
    </label>
  );
}
