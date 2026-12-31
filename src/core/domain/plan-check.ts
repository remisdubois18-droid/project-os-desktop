/**
 * « Vérifier le planning » (D-944, UC-16, UC-21) : relève ce qui fragilise un planning, comme les contrôles usuels d'un planning de projet. Noyau pur :
 * il lit le calcul déjà fait par le Gantt (`criticalPath`) et les règles uniques des dates ; il ne corrige rien et n'écrit rien.
 *
 * Seul le travail qui reste compte : terminé (au statut ou au réel) et annulé sont écartés. Un parent n'est jamais relevé pour ses dates ou son
 * avancement, qui viennent de ses sous-éléments ; sa date limite et les liens posés sur lui comptent. Un élément est relié si l'un de ses parents l'est.
 *
 * Deux seuils, repris de l'usage (contrôles dits « à 14 points ») : 44 jours de travail, environ deux mois, pour une durée ou une marge à regarder.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { progressOf } from './actual-progress';
import type { CriticalPathLink, CriticalPathResult } from './critical-path';
import { formatDateFr } from './dates';
import { stateCategory } from './method-model';
import { constraintBreach, constraintWords, deadlineMissed, isCeiling, schedulingOf } from './task-constraint';
import { plural } from './text';
import type { WorkCalendar } from './workdays';

export const PLAN_CHECK_LONG = 44;

export const PLAN_CHECKS = {
  cycle: { grave: true, title: 'Dépendances en boucle', why: 'Chacune attend l’autre : ces tâches sont hors du calcul. Retirez un des liens.' },
  broken_link: { grave: true, title: 'Dépendances non tenues', why: 'La tâche est prévue avant ce que la dépendance permet. « Recalculer le planning » la remet à sa place.' },
  deadline: { grave: true, title: 'Dates limites dépassées', why: 'La fin prévue tombe après la date limite.' },
  constraint: { grave: true, title: 'Dates imposées non tenues', why: 'Les dates prévues ne respectent pas la contrainte posée sur la tâche.' },
  negative_float: { grave: true, title: 'Marges négatives', why: 'Il manque ces jours de travail pour tenir la suite du planning.' },
  not_updated: { grave: true, title: 'Avancement non à jour', why: 'La date est passée et l’avancement ne le dit pas : notez ce qui est fait, ou déplacez la tâche.' },
  no_dates: { grave: false, title: 'Sans date', why: 'Ces éléments n’entrent pas dans le calcul de la fin du projet.' },
  unlinked: { grave: false, title: 'Reliées à rien', why: 'Si une autre tâche prend du retard, celles-ci ne bougent pas, et inversement.' },
  no_pred: { grave: false, title: 'Qui n’attendent rien', why: 'Elles commencent après le début du planning sans dépendre d’une autre tâche : la raison de leur date n’est écrite nulle part.' },
  no_succ: { grave: false, title: 'Que rien n’attend', why: 'Leur retard ne se verrait sur aucune autre tâche.' },
  imposed: { grave: false, title: 'Dates imposées', why: 'Ces tâches ne peuvent pas être repoussées par celles qui les précèdent. À garder seulement si la date est vraiment fixée.' },
  negative_lag: { grave: false, title: 'Décalages négatifs', why: 'La tâche commence avant la fin prévue par sa dépendance : un chevauchement qui cache souvent une étape à découper.' },
  long: { grave: false, title: 'Durées très longues', why: `Plus de ${PLAN_CHECK_LONG} jours de travail : un retard s’y voit tard. Découpez-les en sous-tâches.` },
  big_float: { grave: false, title: 'Marges très grandes', why: `Plus de ${PLAN_CHECK_LONG} jours de travail de marge : il manque sans doute une dépendance.` },
} as const;
export type PlanCheckKey = keyof typeof PLAN_CHECKS;

export interface PlanFinding {
  key: PlanCheckKey;
  lines: { id: string; detail: string }[];
}
export interface PlanCheckInput {
  def: MethodDefinition;
  /** Éléments du planning, tous : le filtre de l'écran n'y change rien. */
  items: readonly Item[];
  /** Période montrée de chaque élément (celle des sous-éléments pour un parent). */
  tasks: readonly { id: string; start: string | null; end: string | null; milestone?: boolean }[];
  parentIds: ReadonlySet<string>;
  /** Liens écrits. */
  links: readonly CriticalPathLink[];
  cpm: CriticalPathResult;
  calendarOf: (id: string) => WorkCalendar | null;
  refOf: (id: string) => string;
  today: string;
}

const days = (n: number): string => plural(n, 'jour de travail', 'jours de travail');

/** Ce qui est à regarder, dans l'ordre de `PLAN_CHECKS` ; vide : rien à signaler. */
export function checkPlan(a: PlanCheckInput): PlanFinding[] {
  const found = new Map<PlanCheckKey, PlanFinding['lines']>();
  const add = (key: PlanCheckKey, id: string, detail = '') => {
    const lines = found.get(key) ?? [];
    if (!lines.some((l) => l.id === id && l.detail === detail)) found.set(key, [...lines, { id, detail }]);
  };
  const open = new Map(a.items.flatMap((i) => (['done', 'cancelled'].includes(stateCategory(a.def, i.typeKey, i.state) ?? '') || progressOf(i).actualEnd !== null ? [] : [[i.id, i] as const])));
  const spans = new Map(a.tasks.flatMap((t) => (t.start && t.end ? [[t.id, { start: t.milestone ? t.end : t.start, end: t.end }] as const] : [])));
  const scheduled = new Map(a.cpm.tasks.map((t) => [t.id, t]));
  const parentOf = new Map(a.items.map((i) => [i.id, i.parentId ?? null]));
  const withParents = (ends: ReadonlySet<string>) => ({
    has: (id: string): boolean => {
      const seen = new Set<string>();
      for (let x: string | null = id; x !== null && !seen.has(x); x = parentOf.get(x) ?? null) {
        if (ends.has(x)) return true;
        seen.add(x);
      }
      return false;
    },
  });
  const waits = withParents(new Set(a.links.map((l) => l.succ)));
  const awaited = withParents(new Set(a.links.map((l) => l.pred)));
  const first = [...spans.values()].reduce<string | null>((m, s) => (m === null || s.start < m ? s.start : m), null);

  for (const x of a.cpm.excludedTasks) if (x.reason === 'cycle' && open.has(x.id)) add('cycle', x.id);
  for (const l of a.cpm.lateLinks) if (open.has(l.succ)) add('broken_link', l.succ, `${days(l.days)} trop tôt après ${a.refOf(l.pred)}`);
  // Un jour de moins après un jalon, tenu au soir de sa date, fait commencer la tâche le jour même du jalon : rien ne se chevauche (D-1236). Un jalon à midi, si.
  const milestones = new Set(a.tasks.flatMap((t) => (t.milestone ? [t.id] : [])));
  const atNoon = new Set(a.items.flatMap((i) => (i.endHalf ? [i.id] : [])));
  const sameDay = (l: CriticalPathLink): boolean => l.lag === -1 && milestones.has(l.pred) && !atNoon.has(l.pred) && !milestones.has(l.succ) && (l.type ?? 'fs') !== 'ff' && l.type !== 'sf';
  for (const l of a.links) if ((l.lag ?? 0) < 0 && !sameDay(l) && open.has(l.succ)) add('negative_lag', l.succ, `${days(l.lag!)} après ${a.refOf(l.pred)}`);

  for (const [id, item] of open) {
    const parent = a.parentIds.has(id);
    const span = spans.get(id);
    if (!span) {
      if (!parent) add('no_dates', id);
      continue;
    }
    const { constraint, deadline } = schedulingOf(item);
    if (deadlineMissed(deadline, span.end)) add('deadline', id, `fin prévue le ${formatDateFr(span.end)}, limite le ${formatDateFr(deadline)}`);
    if (parent) continue;
    if (constraint) {
      if (constraintBreach(constraint, span, a.calendarOf(id)) !== null) add('constraint', id, constraintWords(constraint));
      else if (isCeiling(constraint.type)) add('imposed', id, constraintWords(constraint));
    }
    const own = progressOf(item);
    if (span.end < a.today) add('not_updated', id, `devait finir le ${formatDateFr(span.end)}`);
    else if (span.start < a.today && own.actualStart === null && own.percentComplete === 0 && stateCategory(a.def, item.typeKey, item.state) !== 'active') add('not_updated', id, `devait commencer le ${formatDateFr(span.start)}`);
    const calc = scheduled.get(id);
    if (calc) {
      if (calc.totalFloat < 0) add('negative_float', id, days(calc.totalFloat));
      else if (calc.totalFloat > PLAN_CHECK_LONG) add('big_float', id, days(calc.totalFloat));
      if (calc.duration > PLAN_CHECK_LONG) add('long', id, days(calc.duration));
    }
    if (spans.size > 1) {
      if (!waits.has(id) && !awaited.has(id)) add('unlinked', id);
      // Une contrainte qui retient la tâche écrit la raison de sa date ; « pas après » ne l'explique pas (D-1242).
      else if (!waits.has(id) && first !== null && span.start > first && (!constraint || constraint.type === 'snlt' || constraint.type === 'fnlt')) add('no_pred', id);
      else if (!awaited.has(id) && a.cpm.finish !== null && span.end < a.cpm.finish) add('no_succ', id);
    }
  }
  return (Object.keys(PLAN_CHECKS) as PlanCheckKey[]).flatMap((key) => (found.has(key) ? [{ key, lines: found.get(key)! }] : []));
}
