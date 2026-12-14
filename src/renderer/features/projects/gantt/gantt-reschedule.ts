/**
 * « Recalculer le planning » dans la vue Gantt (D-323 ; audit du 2026-12-11, FUN-05), sans React : entrée du recalcul du noyau (`reschedule.ts`) lue
 * sur les éléments les plus récents, puis plan d'écriture par l'aide commune `shiftWritesOf` (clés réelles des rôles, jours de la personne en charge).
 * Aucune écriture ici : la vue montre le résultat, puis l'écrit en un seul lot (`writeShift` avec `atomic`) et un seul « Annuler ».
 *
 * Deux façons de recalculer, au choix de la personne à chaque fois :
 * - par défaut, **seulement repousser** (même règle que les gestes du Gantt, D-258) : la date écrite de chaque tâche est son début au plus tôt, comme
 *   une contrainte « Ne pas commencer avant » de Microsoft Project ; une tâche n'est jamais avancée ;
 * - **dès que possible** : chaque tâche qui a des prédécesseurs se place juste après eux, plus tôt s'il le faut (comportement par défaut de Microsoft
 *   Project) ; une tâche sans prédécesseur reste à sa date.
 */
import { reschedule, type FixedReason } from '../../../../core/domain/reschedule';
import { planningSpan } from '../../../../core/domain/workday-spans';
import * as M from './gantt-messages';
import { daysNote, shiftWritesOf, type ShiftContext } from './gantt-shift';
import type { ShiftWrite } from './gantt-write';

export type RescheduleMode = 'push' | 'asap';

export interface RescheduleLine {
  ref: string;
  days: number;
  before: { start: string; end: string };
  after: { start: string; end: string };
}

export type RescheduleProposal =
  | {
      ok: true;
      mode: RescheduleMode;
      writes: (ShiftWrite & { ref: string; days: number })[];
      lines: RescheduleLine[];
      /** Tâches non déplacées : raison du recalcul (`FixedReason`) ou refus du plan d'écriture (texte). */
      kept: { ref: string; why: FixedReason | { text: string }; days: number }[];
      ignoredLinks: number;
      finishBefore: string | null;
      finishAfter: string | null;
      note: string | null;
    }
  | { ok: false; why: string };

export function proposeReschedule(ctx: ShiftContext & { summaryIds: ReadonlySet<string> }, mode: RescheduleMode): RescheduleProposal {
  if (ctx.team === null) return { ok: false, why: M.RESCHEDULE_NO_CALENDAR };
  // Dates fraîches : l'élément le plus récent plutôt que la ligne du modèle (comme `successorWrites`).
  const tasks = ctx.model.planTasks.map((t) => {
    const fresh = ctx.currentItem(t.id);
    const span = fresh ? planningSpan(ctx.def, fresh) : { start: t.start, end: t.end };
    const start = span?.start ?? null;
    const end = span?.end ?? null;
    return {
      id: t.id,
      start,
      end,
      milestone: t.milestone,
      category: t.category,
      calendar: ctx.rowDays.get(t.id)?.calendar ?? null,
      summary: ctx.summaryIds.has(t.id),
      notBefore: mode === 'push' ? (t.milestone ? end : start) : null,
    };
  });
  const plan = reschedule({ tasks, links: ctx.model.cpmLinks, calendar: ctx.team });
  if (plan.status === 'no_calendar') return { ok: false, why: M.RESCHEDULE_NO_CALENDAR };
  if (plan.status === 'cycle') return { ok: false, why: M.rescheduleCycle(plan.ids.map(ctx.refOf)) };
  const w = shiftWritesOf(ctx.def, plan.moves, ctx.currentItem, ctx.rowDays, ctx.team);
  const writes = w.writes.map((x) => ({ item: x.item, fields: x.fields, before: x.before, ref: ctx.refOf(x.step.id), days: x.step.days }));
  const written = new Set(w.writes.map((x) => x.step.id));
  const lines = plan.moves.filter((m) => written.has(m.id)).map((m) => ({ ref: ctx.refOf(m.id), days: m.days, before: m.before, after: { start: m.start, end: m.end } }));
  const kept: Extract<RescheduleProposal, { ok: true }>['kept'] = [
    ...plan.fixed.map((f) => ({ ref: ctx.refOf(f.id), why: f.reason, days: f.days })),
    ...w.kept.map((k) => ({ ref: ctx.refOf(k.step.id), why: { text: k.why }, days: k.step.days })),
  ];
  const mentions = plan.moves.map((m) => ({ mention: ctx.rowDays.get(m.id)?.mention ?? null }));
  return { ok: true, mode, writes, lines, kept, ignoredLinks: plan.ignoredLinks, finishBefore: plan.finishBefore, finishAfter: plan.finishAfter, note: daysNote(mentions) };
}
