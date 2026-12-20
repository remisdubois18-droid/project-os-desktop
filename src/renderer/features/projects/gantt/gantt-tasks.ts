/**
 * Barres passées à SVAR (BAO-3), sans React : une par ligne du modèle, dans l'ordre des lignes. Arbre (FINITIONS-D280 F2) : la barre d'un parent
 * porte ses dates calculées (celles de la ligne), une marque `posParent` (dessin à part, jamais déplacée : la vue refuse le geste) et, quand ses
 * dates propres ne couvrent pas ses sous-éléments, la mention de `wbs-rollup` dans son texte. Aucune hiérarchie de SVAR (`parent`) : la liste reste
 * à plat, dans l'ordre de l'arbre ; le pli est celui de la vue. Un projet sans sous-élément donne exactement les barres d'avant. D-329 : trait de
 * marge (`posFloatPx`) et barre de la référence choisie (`posRef`), voir `gantt-reference.ts`. D-333 : part achevée (`posPercent`), voir
 * `gantt-progress.ts`. C1 (audit du 18/12/2026, PIL-04) : le rouge dit le retard seul (`posLate`, règle du noyau `overdueIds`) ; « critique » n'a
 * plus de « ! » dans le texte, il est dessiné par un contour neutre quand la case « Chemin critique seulement » est cochée. Le texte (référence et
 * titre) est aussi celui de la colonne de gauche (PIL-08).
 */
import type { ITask } from '@svar-ui/react-gantt';
import type { ScheduledTask } from '../../../../core/domain/critical-path';
import type { ReferenceSpan } from '../../../../core/domain/reference-spans';
import { barExtras } from './gantt-reference';
import { localDate, svarEnd } from './gantt-dates';
import { OWN_OUTSIDE } from './gantt-messages';
import type { GanttModel } from './gantt-model';
import type { RowProgress } from './gantt-progress';

export function ganttTasks(
  model: Pick<GanttModel, 'rows' | 'cancelled'>,
  scheduled: ReadonlyMap<string, ScheduledTask>,
  refSpans: ReadonlyMap<string, ReferenceSpan> | null = null,
  progress: ReadonlyMap<string, RowProgress> | null = null,
  late: ReadonlySet<string> | null = null,
): ITask[] {
  return model.rows.map((r) => {
    const s = scheduled.get(r.id);
    const start = localDate(r.start)!;
    const critical = !!s?.critical;
    const text = r.phase ? r.ref : `${r.ref} ${r.title}`;
    const isLate = !r.phase && !model.cancelled.has(r.id) && late?.has(r.id) === true;
    return {
      id: r.id,
      text: r.ownOutside ? `${text} (${OWN_OUTSIDE})` : text,
      start,
      end: r.milestone ? start : svarEnd(r.end)!,
      type: r.milestone ? 'milestone' : 'task',
      posCritical: critical,
      ...(isLate ? { posLate: true } : {}),
      posPhase: r.phase,
      posCancelled: model.cancelled.has(r.id),
      ...(r.hasChildren ? { posParent: true } : {}),
      // Marge et référence (D-329) : dessinées par le gabarit de la barre ; absentes d'un élément annulé.
      ...(model.cancelled.has(r.id) ? {} : barExtrasOf(r, s, refSpans)),
      // Avancement réel (D-333) : part achevée dessinée dans la barre ; rien à 0 %, ni pour un jalon ou un élément annulé.
      ...(!model.cancelled.has(r.id) && !r.milestone && (progress?.get(r.id)?.percent ?? 0) > 0 ? { posPercent: progress!.get(r.id)!.percent } : {}),
    };
  });
}

function barExtrasOf(r: GanttModel['rows'][number], s: ScheduledTask | undefined, refSpans: ReadonlyMap<string, ReferenceSpan> | null) {
  const x = barExtras(r, s, refSpans?.get(r.id));
  return { ...(x.floatPx > 0 ? { posFloatPx: x.floatPx, posFloatDays: s!.totalFloat } : {}), ...(x.ref ? { posRef: x.ref } : {}) };
}
