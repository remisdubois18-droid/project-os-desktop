/** Interrompre une tâche puis la reprendre (FN-11, D-1555), sans React : ce qui s'écrit sur la fiche, et les phrases. */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { formatDateFr } from '../../../../core/domain/dates';
import { halvesChange, halvesOf } from '../../../../core/domain/day-halves';
import { isMilestoneType } from '../../../../core/domain/link-timing';
import { stateCategory } from '../../../../core/domain/method-model';
import { pauseFrom, pausePlan, pausesIn, pausesText, type TaskPause } from '../../../../core/domain/task-pauses';
import { planningSpan } from '../../../../core/domain/workday-spans';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import { planSpan, type DatePlan } from '../gantt/gantt-model';
import { NO_WORKDAYS } from './plan-table-edit';

export const PAUSE_OPEN = 'Interrompre la tâche…';
export const PAUSE_OPEN_AGAIN = 'Interruption…';
export const PAUSE_NO_EFFECT = 'sans effet : hors des dates de la tâche';

/**
 * Une interruption se pose sur une tâche qui dure plus d'un jour, ni jalon, ni terminée, ni annulée ; un parent suit ses sous-éléments. Une tâche déjà
 * interrompue garde le formulaire tant qu'elle n'est pas finie.
 */
export function canPause(def: MethodDefinition, item: Item | undefined): item is Item {
  if (!item || item.deletedAt || item.actualEnd || isMilestoneType(def, item.typeKey)) return false;
  if (['done', 'cancelled'].includes(stateCategory(def, item.typeKey, item.state) ?? '')) return false;
  const span = planningSpan(def, item);
  return span !== null && (span.start < span.end || !!item.pauses);
}

/** Dates et interruptions à écrire quand celles de l'élément deviennent `after` ; `added` : celle qui vient d'être saisie. */
export function planPauses(def: MethodDefinition, item: Item, cal: WorkCalendar | null, after: readonly TaskPause[], added?: TaskPause): DatePlan {
  const span = planningSpan(def, item);
  if (!span || cal === null) return { ok: false, why: NO_WORKDAYS };
  const before = item.pauses ?? [];
  const p = pausePlan(cal, { ...span, halves: halvesOf(item) }, before, after, added);
  if (!p.ok) return { ok: false, why: p.message };
  const plan = planSpan(def, item, { start: span.start, end: p.end });
  return plan.ok ? { ...plan, ...halvesChange(item, p.halves), pauses: { before, after: p.pauses } } : plan;
}

/** Interruption tapée : une nouvelle, ou à la place de `edited`. */
export function planTyped(def: MethodDefinition, item: Item, cal: WorkCalendar | null, stop: string, resume: string, edited: TaskPause | null): DatePlan {
  const read = pauseFrom(stop, resume);
  if (!read.ok) return { ok: false, why: read.message };
  return planPauses(def, item, cal, [...(item.pauses ?? []).filter((p) => !(edited && p.from === edited.from && p.to === edited.to)), read.pause], read.pause);
}

/** « T-3 : interrompue du 05/01/2027 au 08/01/2027. Du 04/01/2027 au 15/01/2027. » */
export function pausesSaid(ref: string, pauses: readonly TaskPause[], span: { start: string; end: string }): string {
  const shown = pausesIn(span, pauses);
  return `${ref} : ${shown.length > 0 ? pausesText(shown) : 'plus d’interruption'}. Du ${formatDateFr(span.start)} au ${formatDateFr(span.end)}.`;
}
