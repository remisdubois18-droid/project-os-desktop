/**
 * Barres passées à SVAR (BAO-3), sans React : une par ligne du modèle, dans l'ordre des lignes. Arbre (FINITIONS-D280 F2) : la barre d'un parent
 * porte ses dates calculées (celles de la ligne), une marque `posParent` (dessin à part, jamais déplacée : la vue refuse le geste) et, quand ses
 * dates propres ne couvrent pas ses sous-éléments, la mention de `wbs-rollup` dans son texte. Aucune hiérarchie de SVAR (`parent`) : la liste reste
 * à plat, dans l'ordre de l'arbre ; le pli est celui de la vue. Un projet sans sous-élément donne exactement les barres d'avant. D-329 : trait de
 * marge (`posFloatPx`) et barre de la référence choisie (`posRef`), voir `gantt-reference.ts`. D-333 : part achevée (`posPercent`), voir
 * `gantt-progress.ts`.
 */
import type { ITask } from '@svar-ui/react-gantt';
import type { ScheduledTask } from '../../../../core/domain/critical-path';
import { dayNumber } from '../../../../core/domain/dates';
import type { ReferenceSpan } from '../../../../core/domain/reference-spans';
import { pauseText } from '../../../../core/domain/task-pauses';
import { barExtras, DAY_PX } from './gantt-reference';
import { localDate, svarEnd } from './gantt-dates';
import { OWN_OUTSIDE } from './gantt-messages';
import type { GanttModel } from './gantt-model';
import type { RowProgress } from './gantt-progress';

/** Ce que les barres montrent en plus (D-555) : bloqué, en retard, terminé, date limite ; tailles comptées à la largeur d'un jour de l'échelle montrée. */
export interface BarMarks {
  dayPx: number;
  today: string;
  blocked: ReadonlyMap<string, string>;
  late: ReadonlySet<string>;
  limits: ReadonlyMap<string, string>;
  /** Couleurs selon une condition (D-1092). */
  colors?: ReadonlyMap<string, string>;
}

/** Barre trop courte pour son texte : le nom est dans le tableau, à gauche. */
const NARROW_PX = 56;

function markOf(r: GanttModel['rows'][number], m: BarMarks, cancelled: boolean): Partial<ITask> {
  if (r.phase || cancelled) return {};
  const px = (from: string, to: string) => (dayNumber(to) - dayNumber(from)) * m.dayPx;
  const limit = m.limits.get(r.id);
  const blocked = m.blocked.has(r.id);
  const whole = px(r.start, r.end) + m.dayPx;
  const holes = (r.pauses ?? []).map((p) => ({ left: px(r.start, p.from), width: px(p.from, p.to) + m.dayPx, text: `Tâche ${pauseText(p)}` }));
  // Le titre s'écrit dans la plus longue partie travaillée de la barre, la première à longueur égale.
  const starts = [0, ...holes.map((h) => h.left + h.width)];
  const room = starts.map((left, i) => ({ left, width: (holes[i]?.left ?? whole) - left })).reduce((a, b) => (b.width > a.width ? b : a));
  return {
    ...(blocked ? { posBlocked: true } : m.colors?.has(r.id) && !r.milestone && !r.hasChildren ? { posColor: m.colors.get(r.id) } : {}),
    ...(!r.hasChildren && r.category === 'done' ? { posFinished: true } : {}),
    ...(!r.milestone && (blocked || m.late.has(r.id)) && m.today > r.end ? { posLatePx: px(r.end, m.today) } : {}),
    // Demi-journée libre au bout d'une barre (D-1368), à la largeur d'un demi-jour.
    ...(r.halves && !r.milestone ? { posHalf: { start: r.halves.start ? m.dayPx / 2 : 0, end: r.halves.end ? m.dayPx / 2 : 0 } } : {}),
    // Interruptions (D-1555) : la barre est vidée du premier au dernier jour sans travail.
    ...(holes.length > 0 ? { posPauses: holes, posRoom: { left: room.left, right: whole - room.left - room.width } } : {}),
    ...(!r.milestone && room.width < NARROW_PX ? { posNarrow: true } : {}),
    // Repère au bout du jour de la date limite, compté depuis le bord gauche de la barre (depuis son centre pour un jalon).
    ...(limit ? { posLimit: { left: r.milestone ? px(r.end, limit) : px(r.start, limit) + m.dayPx, missed: r.end > limit, day: limit } } : {}),
  };
}

export function ganttTasks(
  model: Pick<GanttModel, 'rows' | 'cancelled'>,
  scheduled: ReadonlyMap<string, ScheduledTask>,
  refSpans: ReadonlyMap<string, ReferenceSpan> | null = null,
  progress: ReadonlyMap<string, RowProgress> | null = null,
  marks: BarMarks | null = null,
): ITask[] {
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
      // Marge et référence (D-329) : dessinées par le gabarit de la barre ; absentes d'un élément annulé.
      ...(model.cancelled.has(r.id) ? {} : barExtrasOf(r, s, refSpans, marks?.dayPx)),
      ...(marks ? markOf(r, marks, model.cancelled.has(r.id)) : {}),
      // Avancement réel (D-333) : part achevée dessinée dans la barre ; rien à 0 %, ni pour un jalon ou un élément annulé.
      ...(!model.cancelled.has(r.id) && !r.milestone && (progress?.get(r.id)?.percent ?? 0) > 0 ? { posPercent: progress!.get(r.id)!.percent } : {}),
    };
  });
}

function barExtrasOf(r: GanttModel['rows'][number], s: ScheduledTask | undefined, refSpans: ReadonlyMap<string, ReferenceSpan> | null, dayPx = DAY_PX) {
  const x = barExtras(r, s, refSpans?.get(r.id), dayPx);
  return { ...(x.floatPx > 0 ? { posFloatPx: x.floatPx, posFloatDays: s!.totalFloat } : {}), ...(x.ref ? { posRef: x.ref } : {}) };
}
