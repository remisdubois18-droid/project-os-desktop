/**
 * Marge et planning de référence dessinés dans le Gantt (D-329 (2) et (3)), sans React. SVAR n'est employé que dans son édition gratuite : la marge et
 * la barre de la référence sont dessinées par la vue elle-même, dans le gabarit de la barre (`GanttBarText`), en pixels comptés sur l'échelle par jour
 * (`DAY_PX` jours civils, la largeur d'une colonne du diagramme).
 *
 * - Marge totale : un trait fin après la barre, jusqu'à la fin au plus tard (`lateFinish` du chemin critique), en jours civils ; aucun trait pour une
 *   marge nulle ou négative, un jalon d'étape ou un élément hors du calcul.
 * - Référence : une barre fine sous la barre actuelle, du début à la fin de la référence (fin comprise) ; aucune pour un élément ajouté depuis la
 *   référence ou sans date à la référence.
 * - Jalon (D-333, limite de D-329 levée) : le trait de marge part du jalon ; la référence est un repère (largeur 0) au jour du jalon à la référence,
 *   dessiné en losange gris sous le jalon. Barre d'un parent : trait et barre grise comme une tâche (sa forme en crochet est dessinée sans rogner
 *   ses ajouts, `gantt-actual.css`).
 * - Écart de fin : jours de travail de la personne en charge (sinon de l'équipe) entre la fin de la référence et la fin actuelle, ]référence, actuelle]
 *   comme l'onglet « Références » (`workdayGap`) : positif = retard sur la référence.
 */
import { dayNumber } from '../../../../core/domain/dates';
import type { ReferenceSpan } from '../../../../core/domain/reference-spans';
import { workdayGap } from '../../../../core/domain/workday-spans';
import type { WorkCalendar } from '../../../../core/domain/workdays';

/** Largeur d'un jour dans le diagramme (`cellWidth` de la vue). */
export const DAY_PX = 32;

export interface BarExtras {
  /** Longueur du trait de marge, en pixels ; 0 : aucun. */
  floatPx: number;
  /** Barre de la référence, en pixels depuis le bord gauche de la barre actuelle ; `null` : aucune. */
  ref: { left: number; width: number } | null;
}

export function barExtras(
  row: { start: string; end: string; milestone: boolean; phase: boolean },
  cpm: { totalFloat: number; lateFinish: string | null } | undefined,
  ref: ReferenceSpan | undefined,
  dayPx = DAY_PX,
): BarExtras {
  const floatDays = !row.phase && cpm && cpm.totalFloat > 0 && cpm.lateFinish ? dayNumber(cpm.lateFinish) - dayNumber(row.end) : 0;
  const span = !row.phase && ref && ref !== 'absent' ? ref : null;
  if (row.milestone) return { floatPx: Math.max(0, floatDays) * dayPx, ref: span ? { left: (dayNumber(span.end) - dayNumber(row.end)) * dayPx, width: 0 } : null };
  return {
    floatPx: Math.max(0, floatDays) * dayPx,
    ref: span ? { left: (dayNumber(span.start) - dayNumber(row.start)) * dayPx, width: (dayNumber(span.end) - dayNumber(span.start) + 1) * dayPx } : null,
  };
}

/** Écart de fin sur la référence, en jours de travail ; `null` : pas de date à la référence (ajouté, sans date) ou date hors de 2000 à 2999. */
export function endGap(cal: WorkCalendar | null, current: { end: string }, ref: ReferenceSpan | undefined): number | null {
  if (!cal || !ref || ref === 'absent') return null;
  return workdayGap(cal, ref.end, current.end) ?? null;
}

/** Fin la plus tardive à la référence, parmi les éléments calculés qui y avaient une date ; `null` : aucune. */
export function referenceFinish(ids: readonly string[], spans: ReadonlyMap<string, ReferenceSpan>): string | null {
  let out: string | null = null;
  for (const id of ids) {
    const s = spans.get(id);
    if (s && s !== 'absent' && (out === null || s.end > out)) out = s.end;
  }
  return out;
}
