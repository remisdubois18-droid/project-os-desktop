/**
 * Barres passées à SVAR (BAO-3), sans React : une par ligne du modèle, dans l'ordre des lignes. Arbre (FINITIONS-D280 F2) : la barre d'un parent
 * porte ses dates calculées (celles de la ligne), une marque `posParent` (dessin à part, jamais déplacée : la vue refuse le geste) et, quand ses
 * dates propres ne couvrent pas ses sous-éléments, la mention de `wbs-rollup` dans son texte. Aucune hiérarchie de SVAR (`parent`) : la liste reste
 * à plat, dans l'ordre de l'arbre ; le pli est celui de la vue. Un projet sans sous-élément donne exactement les barres d'avant.
 */
import type { ITask } from '@svar-ui/react-gantt';
import type { ScheduledTask } from '../../../../core/domain/critical-path';
import { localDate, svarEnd } from './gantt-dates';
import { OWN_OUTSIDE } from './gantt-messages';
import type { GanttModel } from './gantt-model';

export function ganttTasks(model: GanttModel, scheduled: ReadonlyMap<string, ScheduledTask>): ITask[] {
  return model.rows.map((r) => {
    const s = scheduled.get(r.id);
    const start = localDate(r.start)!;
    const critical = !!s?.critical;
    const text = r.phase ? r.ref : `${critical ? '! ' : ''}${r.ref} ${r.title}`;
    return {
      id: r.id,
      text: r.ownOutside ? `${text} (${OWN_OUTSIDE})` : text,
      start,
      end: r.milestone ? start : svarEnd(r.end)!,
      type: r.milestone ? 'milestone' : 'task',
      posCritical: critical,
      posPhase: r.phase,
      posCancelled: model.cancelled.has(r.id),
      ...(r.hasChildren ? { posParent: true } : {}),
    };
  });
}
