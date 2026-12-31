/**
 * Contrainte de date et date limite d'une tâche (D-555 ; UC-16, UC-21), comme Microsoft Project : noyau pur, sans base, sans horloge, sans exception.
 *
 * Huit sortes de contrainte (celles de Microsoft Project ; « dès que possible » = aucune contrainte, rien n'est enregistré) :
 * - `alap` le plus tard possible, sans repousser ses suivantes ni la fin du planning ;
 * - `snet` / `fnet` ne pas commencer / finir avant une date ;
 * - `snlt` / `fnlt` ne pas commencer / finir après une date ;
 * - `mso` / `mfo` commencer / finir exactement à une date.
 * Une dépendance qui demande plus tard qu'une contrainte `snlt`, `fnlt`, `mso` ou `mfo` ne la déplace pas : la contrainte est tenue et le conflit est
 * dit (réglage par défaut de Microsoft Project, « les tâches respectent toujours leurs dates de contrainte »).
 *
 * Date limite : un repère qui ne bloque rien. Dépassée par la fin prévue, elle est signalée ; elle borne la fin au plus tard, donc la marge.
 */
import { formatDateFr, isIsoDate } from './dates';
import { halvesOf, type DayHalves } from './day-halves';
import { shiftWorkdays } from './link-timing';
import { checkPauses, type TaskPause } from './task-pauses';
import { isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from './workdays';

export const CONSTRAINT_TYPES = ['alap', 'snet', 'fnet', 'snlt', 'fnlt', 'mso', 'mfo'] as const;
export type ConstraintType = (typeof CONSTRAINT_TYPES)[number];

export interface TaskConstraint {
  type: ConstraintType;
  /** AAAA-MM-JJ ; `null` pour `alap` seulement. */
  date: string | null;
}
export interface TaskScheduling {
  constraint: TaskConstraint | null;
  deadline: string | null;
  /** Demi-journées (D-1368) ; absent : journées entières. */
  halves?: DayHalves;
  /** Arrêts de la tâche (D-1555) ; absent : aucun. */
  pauses?: TaskPause[];
}

export const CONSTRAINT_LABELS: Readonly<Record<ConstraintType, string>> = {
  alap: 'Le plus tard possible',
  snet: 'Ne pas commencer avant le',
  fnet: 'Ne pas finir avant le',
  snlt: 'Commencer au plus tard le',
  fnlt: 'Finir au plus tard le',
  mso: 'Commencer exactement le',
  mfo: 'Finir exactement le',
};
/** « Commencer exactement le 04/01/2027 », partout où une contrainte se lit. */
export const constraintWords = (c: TaskConstraint): string => (c.date === null ? CONSTRAINT_LABELS[c.type] : `${CONSTRAINT_LABELS[c.type]} ${formatDateFr(c.date)}`);
export const NO_CONSTRAINT_LABEL = 'Dès que possible (aucune contrainte)';

export const needsDate = (type: ConstraintType): boolean => type !== 'alap';
/** Contrainte qui empêche de repousser la tâche au-delà d'une date. */
export const isCeiling = (type: ConstraintType): boolean => type === 'snlt' || type === 'fnlt' || type === 'mso' || type === 'mfo';

export const CONSTRAINT_DATE_NEEDED = 'Cette contrainte demande une date.';
export const CONSTRAINT_DATE_UNWANTED = '« Le plus tard possible » n’a pas de date.';
export const SCHEDULING_DATE_INVALID = 'Cette date n’existe pas, ou elle est hors de 2000 à 2999.';

const inBounds = (iso: string): boolean => isIsoDate(iso) && iso >= MIN_DATE && iso <= MAX_DATE;

export type SchedulingCheck = { ok: true } | { ok: false; field: 'constraint' | 'deadline' | 'pauses'; message: string };

export function checkScheduling(s: TaskScheduling): SchedulingCheck {
  if (s.constraint) {
    if (needsDate(s.constraint.type) && s.constraint.date === null) return { ok: false, field: 'constraint', message: CONSTRAINT_DATE_NEEDED };
    if (!needsDate(s.constraint.type) && s.constraint.date !== null) return { ok: false, field: 'constraint', message: CONSTRAINT_DATE_UNWANTED };
    if (s.constraint.date !== null && !inBounds(s.constraint.date)) return { ok: false, field: 'constraint', message: SCHEDULING_DATE_INVALID };
  }
  if (s.deadline !== null && !inBounds(s.deadline)) return { ok: false, field: 'deadline', message: SCHEDULING_DATE_INVALID };
  const refused = checkPauses(s.pauses ?? []);
  return refused === null ? { ok: true } : { ok: false, field: 'pauses', message: refused };
}

/** Contrainte, date limite, demi-journées et arrêts d'un élément (champs absents : aucun). */
export function schedulingOf(item: {
  constraintType?: ConstraintType | undefined;
  constraintDate?: string | undefined;
  deadline?: string | undefined;
  startHalf?: true | undefined;
  endHalf?: true | undefined;
  pauses?: TaskPause[] | undefined;
}): TaskScheduling {
  const halves = halvesOf(item);
  return { constraint: item.constraintType ? { type: item.constraintType, date: item.constraintDate ?? null } : null, deadline: item.deadline ?? null, ...(halves ? { halves } : {}), ...(item.pauses?.length ? { pauses: item.pauses } : {}) };
}

/** Telle qu'un élément la garde : sans demi-journée ni arrêt, rien n'est dit. */
export const storedScheduling = ({ halves, pauses, ...s }: TaskScheduling): TaskScheduling => ({ ...s, ...(halves && (halves.start || halves.end) ? { halves } : {}), ...(pauses?.length ? { pauses } : {}) });
/** Une contrainte, une date limite, une demi-journée ou un arrêt est posé. */
export const hasScheduling = (s: TaskScheduling): boolean => s.constraint !== null || s.deadline !== null || s.halves !== undefined || (s.pauses?.length ?? 0) > 0;

/**
 * Contrainte et date limite d'un élément recopié : chaque date passe par `dateOf`, comme les autres dates de l'élément (`null` : effacée, et la
 * contrainte avec elle). « Le plus tard possible » n'a pas de date : elle est gardée. Un arrêt dont une date s'efface disparaît.
 */
export function redateScheduling(s: TaskScheduling, dateOf: (iso: string) => string | null): TaskScheduling {
  const c = s.constraint;
  const date = c !== null && c.date !== null ? dateOf(c.date) : null;
  return { constraint: c === null || (needsDate(c.type) && date === null) ? null : { type: c.type, date }, deadline: s.deadline === null ? null : dateOf(s.deadline), ...(s.halves ? { halves: s.halves } : {}), ...redated(s.pauses, dateOf) };
}
function redated(pauses: TaskPause[] | undefined, dateOf: (iso: string) => string | null): { pauses?: TaskPause[] } {
  const kept = (pauses ?? []).flatMap((p) => {
    const [from, to] = [dateOf(p.from), dateOf(p.to)];
    return from !== null && to !== null && from <= to ? [{ from, to }] : [];
  });
  return kept.length > 0 ? { pauses: kept } : {};
}

/**
 * Date qu'une contrainte « exactement » demande vraiment : un jour non travaillé est remplacé par le jour de travail suivant (début) ou précédent (fin),
 * comme le recalcul la place. Les autres contraintes gardent leur date, qui est une borne.
 */
export function heldDate(c: TaskConstraint, calendar: WorkCalendar | null): string | null {
  if (c.date === null || calendar === null || (c.type !== 'mso' && c.type !== 'mfo') || isWorkday(calendar, c.date)) return c.date;
  return shiftWorkdays(calendar, c.date, c.type === 'mso' ? 1 : -1) ?? c.date;
}

/**
 * Sens du manquement de `span` à sa contrainte : trop tôt, trop tard, ou tenue (`null`). Un jalon tient dans le jour de sa fin. `calendar` : jours de
 * travail de la tâche, `null` s'ils ne sont pas lus.
 */
export function constraintBreach(c: TaskConstraint | null, span: { start: string; end: string }, calendar: WorkCalendar | null): 'early' | 'late' | null {
  const date = c && heldDate(c, calendar);
  if (!c || !date) return null;
  const edge = c.type === 'snet' || c.type === 'snlt' || c.type === 'mso' ? span.start : span.end;
  if ((c.type === 'snet' || c.type === 'fnet' || c.type === 'mso' || c.type === 'mfo') && edge < date) return 'early';
  if (isCeiling(c.type) && edge > date) return 'late';
  return null;
}

/** La fin prévue dépasse la date limite. */
export const deadlineMissed = (deadline: string | null, end: string): boolean => deadline !== null && end > deadline;
