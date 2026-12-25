/**
 * Saisies du tableau du planning (D-555), sans React : une date, une durée ou un pourcentage tapés deviennent un plan d'écriture sur les clés réelles
 * de l'élément (`DatePlan`, comme un geste du Gantt : même écriture, mêmes suivantes repoussées, même « Annuler »).
 *
 * Règles de Microsoft Project : changer le début garde la durée (la fin suit) ; changer la fin ou la durée garde le début. Un élément qui n'a qu'une
 * échéance écrite reçoit un début quand on tape son début ou sa durée (la durée se compte alors en remontant depuis l'échéance).
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dueKeyOf, startKeyOf } from '../../../../core/domain/automation-dates';
import { isIsoDate } from '../../../../core/domain/dates';
import { shiftWorkdays } from '../../../../core/domain/link-timing';
import { findType } from '../../../../core/domain/method-model';
import { countWorkdays, isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from '../../../../core/domain/workdays';
import { planResizeEnd, planResizeStart, planSpan, type DatePlan } from '../gantt/gantt-model';

export const DATE_REFUSED = 'Cette date n’existe pas, ou elle est hors de 2000 à 2999.';
export const DURATION_REFUSED = 'La durée est un nombre entier de jours de travail, de 1 à 2000.';
export const NO_WORKDAYS = 'Les jours de travail ne sont pas lus : changez plutôt la fin.';

const DURATION_MAX = 2000;

const startWritten = (def: MethodDefinition, item: Item): string | null => {
  const key = startKeyOf(findType(def, item.typeKey));
  const v = key ? item.fields[key] : null;
  return typeof v === 'string' && isIsoDate(v) ? v : null;
};
const inBounds = (iso: string): boolean => isIsoDate(iso) && iso >= MIN_DATE && iso <= MAX_DATE;

/** Début tapé : la durée en jours de travail est gardée. `span` : période montrée. */
export function planStartAt(def: MethodDefinition, item: Item, span: { start: string; end: string }, iso: string, cal: WorkCalendar | null): DatePlan {
  if (!inBounds(iso)) return { ok: false, why: DATE_REFUSED };
  const from = startWritten(def, item);
  if (from === null) return planResizeStart(def, item, span.start, span.end, () => iso);
  const end = keepDuration(span, iso, cal);
  if (end === null) return { ok: false, why: DATE_REFUSED };
  return planSpan(def, item, { start: iso, end });
}

function keepDuration(span: { start: string; end: string }, start: string, cal: WorkCalendar | null): string | null {
  if (cal === null) {
    const gap = Date.parse(`${span.end}T00:00:00Z`) - Date.parse(`${span.start}T00:00:00Z`);
    const end = new Date(Date.parse(`${start}T00:00:00Z`) + gap).toISOString().slice(0, 10);
    return inBounds(end) ? end : null;
  }
  return endAfter(cal, start, Math.max(1, countWorkdays(cal, span.start, span.end)));
}

/** Dernier des `days` jours de travail comptés depuis `start`. */
function endAfter(cal: WorkCalendar, start: string, days: number): string | null {
  const first = isWorkday(cal, start) ? start : shiftWorkdays(cal, start, 1);
  return first === null || days <= 1 ? first : shiftWorkdays(cal, first, days - 1);
}

/** Fin tapée : le début reste ; un jalon ou un élément qui n'a qu'une date change de date. */
export function planEndAt(def: MethodDefinition, item: Item, span: { start: string; end: string }, iso: string, milestone: boolean): DatePlan {
  if (!inBounds(iso)) return { ok: false, why: DATE_REFUSED };
  return milestone || startWritten(def, item) === null ? planSpan(def, item, { start: iso, end: iso }) : planResizeEnd(def, item, span.end, () => iso);
}

/** Durée tapée, en jours de travail : le début reste, la fin suit ; sans début écrit, le début se compte en remontant depuis l'échéance. */
export function planDuration(def: MethodDefinition, item: Item, span: { start: string; end: string }, text: string, cal: WorkCalendar | null): DatePlan {
  const t = text.trim().replace(/\s*(j|jours?)$/i, '');
  const days = /^\d{1,4}$/.test(t) ? Number(t) : 0;
  if (days < 1 || days > DURATION_MAX) return { ok: false, why: DURATION_REFUSED };
  if (cal === null) return { ok: false, why: NO_WORKDAYS };
  if (startWritten(def, item) !== null) return planResizeEnd(def, item, span.end, () => endAfter(cal, span.start, days));
  const last = isWorkday(cal, span.end) ? span.end : shiftWorkdays(cal, span.end, -1);
  return planResizeStart(def, item, span.start, span.end, () => (last === null ? null : days === 1 ? last : shiftWorkdays(cal, last, -(days - 1))));
}

/** Dates données à un élément qui n'en a pas : du premier jour de travail à partir d'aujourd'hui, un jour. `null` : aucun champ de date. */
export function firstDates(def: MethodDefinition, typeKey: string, today: string, cal: WorkCalendar | null): Record<string, string> | null {
  const type = findType(def, typeKey);
  const day = cal === null || isWorkday(cal, today) ? today : shiftWorkdays(cal, today, 1);
  const keys = [startKeyOf(type), dueKeyOf(type)].filter((k): k is string => !!k);
  return day === null || keys.length === 0 ? null : Object.fromEntries(keys.map((k) => [k, day]));
}
