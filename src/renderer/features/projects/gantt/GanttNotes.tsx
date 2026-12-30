/** Sous la liste du Gantt : liens vers un autre projet, retards sur une dépendance, éléments hors du calcul. */
import type { CriticalPathResult } from '../../../../core/domain/critical-path';
import * as M from './gantt-messages';
import type { GanttModel } from './gantt-model';

export function GanttNotes({ external, lateLinks, excluded, refOf }: { external: GanttModel['external']; lateLinks: CriticalPathResult['lateLinks']; excluded: CriticalPathResult['excludedTasks']; refOf: (id: string) => string }) {
  return (
    <>
      {external.length > 0 && (
        <section data-testid="gantt-external">
          <h3 className="small">{M.OTHER_PROJECT_TITLE}</h3>
          <ul>
            {external.map((x) => (
              <li key={`${x.id}-${x.direction}`}>
                {x.direction === 'pred' ? M.externalPred(refOf(x.itemId), x) : M.externalSucc(refOf(x.itemId), x)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {lateLinks.length > 0 && (
        <section data-testid="gantt-late">
          <h3 className="small">{M.LATE_TITLE}</h3>
          <ul>
            {lateLinks.map((l) => (
              <li key={`${l.pred}-${l.succ}`}>{M.lateLine(refOf(l.succ), refOf(l.pred), l)}</li>
            ))}
          </ul>
        </section>
      )}
      {excluded.length > 0 && (
        <section data-testid="gantt-excluded">
          <h3 className="small">{M.EXCLUDED_TITLE}</h3>
          <ul>
            {excluded.map((x) => (
              <li key={x.id}>
                {refOf(x.id)} : {M.excludedReason(x.reason)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
