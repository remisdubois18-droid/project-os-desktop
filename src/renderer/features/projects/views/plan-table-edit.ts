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
import { countedHalves, fitsHours, fromHalves, halfAt, halfCalendar, halvesChange, halvesOf, parseDuration } from '../../../../core/domain/day-halves';
import { shiftWorkdays } from '../../../../core/domain/link-timing';
import { findType } from '../../../../core/domain/method-model';
import { countWorkdays, isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from '../../../../core/domain/workdays';
import { planResizeEnd, planResizeStart, planSpan, type DatePlan } from '../gantt/gantt-model';

export const DATE_REFUSED = 'Cette date n’existe pas, ou elle est hors de 2000 à 2999.';
export const DURATION_REFUSED = 'La durée se compte en jours de travail, de 0,5 à 2000 : « 3 », « 1,5 » ou « 4 h » pour une demi-journée.';
export const HOURS_REFUSED = 'Avec les horaires de cette personne, cette durée ne tient pas à ces dates : ajoutez ou ôtez une demi-journée.';
export const NO_WORKDAYS = 'Les jours de travail ne sont pas lus : changez plutôt la fin.';

/** En demi-journées. */
const DURATION_MAX = 4000;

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

/**
 * Durée tapée, en jours de travail, en demi-journées ou en heures (D-1368) : le début reste, la fin suit ; sans début écrit, le début se compte en remontant
 * depuis l'échéance. Le bout qui reste garde sa demi-journée, l'autre prend celle que demande la durée.
 */
export function planDuration(def: MethodDefinition, item: Item, span: { start: string; end: string }, text: string, cal: WorkCalendar | null): DatePlan {
  const count = parseDuration(text) ?? 0;
  if (count < 1 || count > DURATION_MAX) return { ok: false, why: DURATION_REFUSED };
  if (cal === null) return { ok: false, why: NO_WORKDAYS };
  if (count % 2 === 1 || halvesOf(item)) return planHalves(def, item, span, count, cal);
  const days = count / 2;
  if (startWritten(def, item) !== null) return planResizeEnd(def, item, span.end, () => endAfter(cal, span.start, days));
  const last = isWorkday(cal, span.end) ? span.end : shiftWorkdays(cal, span.end, -1);
  return planResizeStart(def, item, span.start, span.end, () => (last === null ? null : days === 1 ? last : shiftWorkdays(cal, last, -(days - 1))));
}

function planHalves(def: MethodDefinition, item: Item, span: { start: string; end: string }, count: number, cal: WorkCalendar): DatePlan {
  const counted = countedHalves(cal, { ...span, halves: halvesOf(item) });
  const half = halfCalendar(cal);
  const fromStart = startWritten(def, item) !== null;
  const edge = fromStart ? span.start : span.end;
  const day = isWorkday(cal, edge) ? edge : shiftWorkdays(cal, edge, fromStart ? 1 : -1);
  const own = (fromStart ? counted.start : !counted.end) ? 1 : 0;
  // Le bout qui reste garde sa demi-journée, ou prend l'autre si la durée ne tient pas dans les heures de la personne (elle ne travaille que l'après-midi).
  const places = day === null ? [] : ([own, own === 1 ? 0 : 1] as const).flatMap((h) => {
    const kept = halfAt(day, h);
    const other = count === 1 ? kept : shiftWorkdays(half, kept, fromStart ? count - 1 : 1 - count);
    return other === null ? [] : [fromStart ? { start: kept, end: other } : { start: other, end: kept }];
  });
  const place = places.find((x) => fitsHours(half, x));
  if (places.length > 0 && !place) return { ok: false, why: HOURS_REFUSED };
  const to = place && fromHalves(cal, { ...place, milestone: false });
  const plan = fromStart ? planResizeEnd(def, item, span.end, () => to?.end ?? null) : planResizeStart(def, item, span.start, span.end, () => to?.start ?? null);
  if (!plan.ok) return plan;
  const { halves: _whole, ...dates } = plan;
  return { ...dates, ...halvesChange(item, to!.halves) };
}

/** Dates données à un élément qui n'en a pas : du premier jour de travail à partir d'aujourd'hui, un jour. `null` : aucun champ de date. */
export function firstDates(def: MethodDefinition, typeKey: string, today: string, cal: WorkCalendar | null): Record<string, string> | null {
  const type = findType(def, typeKey);
  const day = cal === null || isWorkday(cal, today) ? today : shiftWorkdays(cal, today, 1);
  const keys = [startKeyOf(type), dueKeyOf(type)].filter((k): k is string => !!k);
  return day === null || keys.length === 0 ? null : Object.fromEntries(keys.map((k) => [k, day]));
}
