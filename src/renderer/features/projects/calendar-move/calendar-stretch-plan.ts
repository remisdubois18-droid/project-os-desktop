/**
 * Manier une barre du calendrier (D-1387, UC-16), sans React ni écriture : la prendre par n'importe lequel de ses jours, tirer un de ses bords,
 * créer un élément sur plusieurs jours. Le déplacement lui-même reste celui de `calendar-move-plan.ts`.
 *
 * - Le jour pris suit la souris : pris au 2e jour et posé un jour plus loin, l'élément se décale d'un jour. Entre le jour pris et la fin, les jours de
 *   travail restent les mêmes, même si la barre finit un samedi ou se prend par un dimanche. Un jour visé que l'on ne travaille pas mène au jour de travail suivant, dans le sens du geste, comme au Gantt. Pris
 *   par son dernier jour, l'élément finit exactement au jour visé, comme avant (D-557).
 * - Un bord tiré prend exactement le jour visé, même un jour non travaillé (D-136) ; l'autre bord ne bouge pas.
 * - Un type sans début ne s'allonge pas ; un jalon tient en un jour, sauf s'il a déjà un dernier jour (une bascule de week-end, D-1226).
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dueKeyOf, startKeyOf } from '../../../../core/domain/automation-dates';
import { dayNumber, isIsoDate } from '../../../../core/domain/dates';
import { dayFields, heldSpan, lastDay } from '../../../../core/domain/last-day';
import { shiftWorkdays } from '../../../../core/domain/link-timing';
import { findType } from '../../../../core/domain/method-model';
import { countWorkdays, isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from '../../../../core/domain/workdays';
import { dropDay, shiftDays } from '../gantt/gantt-dates';
import { END_BEFORE_START, NO_START_ROLE } from '../gantt/gantt-messages';
import { holdsOffDay, shownDateKey } from './calendar-move-plan';
import { MILESTONE_ONE_DAY, OUT_OF_RANGE } from './calendar-move-messages';

/** Ce que la personne tient : un jour de la barre, et la barre telle qu'elle la voyait à ce moment (elle a pu changer ailleurs depuis). */
export interface HeldBar {
  day: string;
  start: string;
  end: string;
}
export type CalendarEdge = 'start' | 'end';

const inRange = (iso: string): boolean => isIsoDate(iso) && iso >= MIN_DATE && iso <= MAX_DATE;

/**
 * Jour de travail de la barre que la souris emporte : le jour tenu. Tenu un jour chômé, c'est le jour de travail voisin dans la barre, celui d'où vient le
 * geste : la barre avance ou recule toujours, et passe par le jour visé. `null` : la barre n'a aucun jour de travail.
 */
function carriedDay(cal: WorkCalendar, held: HeldBar, diff: number): string | null {
  const near = (step: 1 | -1): string | null => {
    for (let day = held.day; day >= held.start && day <= held.end; day = shiftDays(day, step)) if (isWorkday(cal, day)) return day;
    return null;
  };
  return diff > 0 ? (near(-1) ?? near(1)) : (near(1) ?? near(-1));
}

/** Dernier jour de la barre quand le jour tenu est posé sur `target`. Jours non lus : jours du calendrier. */
export function carriedEnd(def: MethodDefinition, item: Item, held: HeldBar, target: string, cal: WorkCalendar | null): string {
  const diff = dayNumber(target) - dayNumber(held.day);
  const exact = shiftDays(held.end, diff);
  if (diff === 0 || held.day === held.end || cal === null || !inRange(held.start) || !inRange(held.day) || !inRange(held.end) || holdsOffDay(def, item, cal)) return exact;
  const day = carriedDay(cal, held, diff);
  if (day === null) return dropDay(cal, held.end, diff) ?? exact;
  const landing = dropDay(cal, held.day, diff);
  return (landing && shiftWorkdays(cal, landing, countWorkdays(cal, day, held.end) - 1)) ?? exact;
}

/** Champs du premier et du dernier jour d'un élément créé sur plusieurs jours ; `null` : ce type n'a pas les deux. */
export function rangeKeys(def: MethodDefinition, typeKey: string): { start: string; end: string } | null {
  const own = dayFields(def, typeKey);
  if (own) return { start: own.date, end: own.last };
  const type = findType(def, typeKey);
  const [start, end] = [startKeyOf(type), dueKeyOf(type)];
  return start && end && start !== end && !type!.traits.includes('milestone') ? { start, end } : null;
}

/** Pourquoi cet élément ne s'allonge pas ici ; `null` : ses bords se tirent. */
export function stretchRefusal(def: MethodDefinition, item: Item): string | null {
  const keys = rangeKeys(def, item.typeKey);
  const milestone = findType(def, item.typeKey)?.traits.includes('milestone') === true;
  if (milestone && !lastDay(def, item)) return MILESTONE_ONE_DAY;
  // Type à rôles `date` et `due` dont la date est écrite : la pastille montre cette date, pas la fin de la période.
  const shown = shownDateKey(def, item);
  return keys && (shown === keys.end || dayFields(def, item.typeKey)) ? null : NO_START_ROLE;
}

export type StretchPlan =
  | { ok: true; fields: Record<string, string>; before: Record<string, string | null>; start: string; end: string; /** Le jour visé n'est pas un jour de travail. */ offDay: boolean }
  /** `why` nul : le bord n'a pas changé de jour. */
  | { ok: false; why: string | null };

/** Un bord tiré jusqu'à `target`. Un élément qui n'avait que sa fin reçoit un début : le jour où il était montré, ou le jour visé. */
export function planCalendarStretch(def: MethodDefinition, item: Item, edge: CalendarEdge, target: string, cal: WorkCalendar | null): StretchPlan {
  const refusal = stretchRefusal(def, item);
  if (refusal) return { ok: false, why: refusal };
  const keys = rangeKeys(def, item.typeKey)!;
  const span = heldSpan(def, item)!;
  if (!inRange(target)) return { ok: false, why: OUT_OF_RANGE };
  if (target === span[edge]) return { ok: false, why: null };
  const to = { ...span, [edge]: target };
  if (to.end < to.start) return { ok: false, why: END_BEFORE_START };
  const fields: Record<string, string> = {};
  const before: Record<string, string | null> = {};
  for (const side of ['start', 'end'] as const) {
    const was = item.fields[keys[side]];
    if (was === to[side]) continue;
    fields[keys[side]] = to[side];
    before[keys[side]] = typeof was === 'string' && was !== '' ? was : null;
  }
  return { ok: true, fields, before, ...to, offDay: cal !== null && !isWorkday(cal, target) };
}

/** Allonger ou raccourcir au clavier (Alt + Maj + flèche) : écart de la fin en jours du calendrier, ou `null` (touche non prise). */
export function stretchDelta(e: { key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): number | null {
  if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return null;
  return e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' ? -7 : e.key === 'ArrowDown' ? 7 : null;
}

/** Barre dessinée pendant qu'un bord est tiré jusqu'au jour `iso` : il ne passe jamais de l'autre côté de la barre. */
export function stretchedBar(bar: { start: string; end: string }, edge: CalendarEdge, iso: string): { start: string; end: string } {
  return edge === 'end' ? { start: bar.start, end: iso < bar.start ? bar.start : iso } : { start: iso > bar.end ? bar.end : iso, end: bar.end };
}
/** Deux jours touchés l'un après l'autre, dans l'ordre du calendrier. */
export const rangeOf = (a: string, b: string): { start: string; end: string } => (a <= b ? { start: a, end: b } : { start: b, end: a });
