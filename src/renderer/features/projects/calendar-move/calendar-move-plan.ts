/**
 * Glisser une date dans le calendrier (BAO-26, étape 3 ; UC-16), sans React : plan d'écriture d'une pastille déposée sur un autre jour (souris) ou
 * déplacée au clavier (Alt + flèches). Aucune écriture ici : `use-calendar-move.tsx` écrit par `writeDates` (`gantt/gantt-write.ts`).
 *
 * Règles (fiche BAO-26, étape 3) :
 * - la date écrite est **celle que la vue montre** : la clé du rôle `date` si elle est renseignée, sinon celle du rôle `due` — la même lecture que
 *   `dateOf(def, i, 'date', 'due')` de `CalendarView.tsx` (`roleDate` du noyau), jamais une clé devinée ;
 * - elle prend **exactement** le jour visé, même un jour non travaillé (D-136 (4) : une date n'est jamais déplacée par le produit ; la vue le dit) ;
 * - si l'élément a aussi un début (rôle `start`) et que la date montrée est sa fin (`dueKeyOf`), sa durée en jours de travail est gardée : le début est
 *   recompté à rebours depuis la fin (`spanUntil`), sur les jours de la personne responsable, sinon
 *   de l'équipe ; jours de l'équipe non lus : jours du calendrier (la vue le dit) ;
 * - une session de formation ou une mise en production de plusieurs jours se pose par son dernier jour, qui porte la pastille ; elle garde sa durée
 *   en jours de travail (D-873, D-1226), ou en jours du calendrier quand elle commence ou finit un jour non travaillé (une bascule de week-end) ;
 * - aucune autre date ne bouge ici (successeurs : seulement par le bouton « Repousser les suivantes », question 2).
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dueKeyOf, startKeyOf } from '../../../../core/domain/automation-dates';
import { dayNumber, isIsoDate } from '../../../../core/domain/dates';
import { lastDay } from '../../../../core/domain/last-day';
import { spanUntil } from '../../../../core/domain/link-timing';
import { findType } from '../../../../core/domain/method-model';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { countWorkdays, isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from '../../../../core/domain/workdays';
import { shiftDays } from '../gantt/gantt-dates';
import { planSpan } from '../gantt/gantt-model';
import type { SuccessorWrites } from '../gantt/gantt-shift';
import { DEPS_UNREAD, NO_DATE, ONLY_BY_BUTTON, OUT_OF_RANGE, successorsLate, successorsUnplanned } from './calendar-move-messages';

/** Clé du champ dont la date est montrée par le calendrier (dernier jour d'un élément de plusieurs jours, sinon rôle `date`, sinon `due`), ou `null`. */
export function shownDateKey(def: MethodDefinition, item: Item): string | null {
  const last = lastDay(def, item);
  if (last) return last.key;
  const roles = findType(def, item.typeKey)?.roles;
  for (const key of [roles?.date, roles?.due]) if (key && isIsoDate(item.fields[key])) return key;
  return null;
}

const inRange = (iso: string): boolean => isIsoDate(iso) && iso >= MIN_DATE && iso <= MAX_DATE;

export type CalendarMovePlan =
  | {
      ok: true;
      fields: Record<string, string>;
      before: Record<string, string | null>;
      /** Période après le geste (fin comprise), pour le plan des successeurs. */
      start: string;
      end: string;
      /** Le début a été décalé avec la date montrée (durée gardée). */
      startMoved: boolean;
      /** Le jour visé n'est pas un jour de travail du calendrier compté. */
      offDay: boolean;
      /** `calendar` : jours de l'équipe non lus, durée comptée en jours du calendrier ; `off` : comptée ainsi car elle tient un jour non travaillé. */
      counted: 'workdays' | 'calendar' | 'off';
    }
  | { ok: false; why: string }
  /** Déposé sur son propre jour : rien à faire, rien à dire. */
  | { ok: false; why: null };

/** La période finit exactement au jour visé, même chômé ; son début est recompté à rebours pour garder sa durée. Sans calendrier : jours du calendrier. */
function spanEndingAt(span: { start: string; end: string }, target: string, cal: WorkCalendar | null): { start: string; end: string } | null {
  if (span.start === span.end) return { start: target, end: target };
  if (cal === null) return { start: shiftDays(span.start, dayNumber(target) - dayNumber(span.end)), end: target };
  const back = spanUntil(cal, target, countWorkdays(cal, span.start, span.end), false);
  return back === null ? null : { start: back.start, end: target };
}

/** Bascule ou session qui commence ou finit un jour non travaillé : elle garde ses jours du calendrier, sans quoi son week-end se perdrait. */
export function holdsOffDay(def: MethodDefinition, item: Item, cal: WorkCalendar): boolean {
  const last = lastDay(def, item);
  return last !== null && last.start < last.end && !(isWorkday(cal, last.start) && isWorkday(cal, last.end));
}

/**
 * Plan d'un geste : `target` est le jour visé ; `cal` les jours de la personne responsable (sinon de l'équipe), `null` s'ils ne sont pas lus.
 */
export function planCalendarMove(def: MethodDefinition, item: Item, target: string, cal: WorkCalendar | null): CalendarMovePlan {
  const key = shownDateKey(def, item);
  if (!key) return { ok: false, why: NO_DATE };
  const shown = item.fields[key] as string;
  if (!inRange(target)) return { ok: false, why: OUT_OF_RANGE };
  if (target === shown) return { ok: false, why: null };
  const type = findType(def, item.typeKey);
  const offDay = cal ? !isWorkday(cal, target) : false;
  const counted = cal ? 'workdays' : 'calendar';
  // Session ou mise en production : ses deux dates partent ensemble, sinon la fin précéderait le début et le geste serait refusé (D-873, D-1226).
  const last = lastDay(def, item);
  if (last) {
    const holdsOff = cal !== null && holdsOffDay(def, item, cal);
    const to = spanEndingAt(last, target, holdsOff ? null : cal);
    if (to === null || !inRange(to.start)) return { ok: false, why: OUT_OF_RANGE };
    const first = type!.roles!.date!;
    return { ok: true, fields: { [first]: to.start, [key]: to.end }, before: { [first]: last.start, [key]: last.end }, start: to.start, end: to.end, startMoved: last.start < last.end, offDay, counted: holdsOff ? 'off' : counted };
  }
  // Date montrée qui n'est pas la fin de la période (un type à rôles `date` et `due`, date renseignée) : elle seule change.
  if (key !== dueKeyOf(type)) return { ok: true, fields: { [key]: target }, before: { [key]: shown }, start: target, end: target, startMoved: false, offDay, counted };
  const span = planningSpan(def, item)!;
  const to = spanEndingAt(span, target, cal);
  if (to === null || !inRange(to.start)) return { ok: false, why: OUT_OF_RANGE };
  const p = planSpan(def, item, to);
  if (!p.ok) return { ok: false, why: p.why };
  const startKey = startKeyOf(type);
  const startMoved = !!startKey && startKey !== key && p.fields[startKey] !== undefined;
  return { ok: true, fields: p.fields, before: p.before, start: p.start, end: p.end, startMoved, offDay, counted };
}

/** Geste du clavier (Alt + flèche, sans autre touche) : écart en jours du calendrier, ou `null` (touche non prise). */
export function keyDelta(e: { key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): number | null {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  return e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' ? -7 : e.key === 'ArrowDown' ? 7 : null;
}

/**
 * Période de planning de l'élément **après** le geste (`planningSpan`, comme « Repousser les suivantes ») : c'est elle que le contrôle des suivantes
 * reçoit. Un type à rôles `date` et `due` dont la date est renseignée garde ainsi sa période début → échéance (la date montrée seule ne la change pas).
 */
export function spanAfterMove(def: MethodDefinition, item: Item, fields: Record<string, string>): { start: string; end: string } | null {
  return planningSpan(def, { ...item, fields: { ...item.fields, ...fields } });
}

/** Phrases des suivantes après un geste écrit, et « Repousser les suivantes » offert ou non. `null` : liens non lus (échec, ou pas encore lus). */
export function successorsReport(late: SuccessorWrites | null): { parts: string[]; push: boolean } {
  if (late === null) return { parts: [DEPS_UNREAD], push: false };
  if (!late.ok) return { parts: [successorsUnplanned(late.why)], push: false };
  if (late.writes.length === 0) return { parts: [], push: false };
  return { parts: [successorsLate(late.writes.map((w) => w.ref)), ONLY_BY_BUTTON], push: true };
}
