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
import { isIsoDate } from './dates';
import { MAX_DATE, MIN_DATE } from './workdays';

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
export const NO_CONSTRAINT_LABEL = 'Dès que possible (aucune contrainte)';

export const needsDate = (type: ConstraintType): boolean => type !== 'alap';
/** Contrainte qui empêche de repousser la tâche au-delà d'une date. */
export const isCeiling = (type: ConstraintType): boolean => type === 'snlt' || type === 'fnlt' || type === 'mso' || type === 'mfo';

export const CONSTRAINT_DATE_NEEDED = 'Cette contrainte demande une date.';
export const CONSTRAINT_DATE_UNWANTED = '« Le plus tard possible » n’a pas de date.';
export const SCHEDULING_DATE_INVALID = 'Cette date n’existe pas, ou elle est hors de 2000 à 2999.';

const inBounds = (iso: string): boolean => isIsoDate(iso) && iso >= MIN_DATE && iso <= MAX_DATE;

export type SchedulingCheck = { ok: true } | { ok: false; field: 'constraint' | 'deadline'; message: string };

export function checkScheduling(s: TaskScheduling): SchedulingCheck {
  if (s.constraint) {
    if (needsDate(s.constraint.type) && s.constraint.date === null) return { ok: false, field: 'constraint', message: CONSTRAINT_DATE_NEEDED };
    if (!needsDate(s.constraint.type) && s.constraint.date !== null) return { ok: false, field: 'constraint', message: CONSTRAINT_DATE_UNWANTED };
    if (s.constraint.date !== null && !inBounds(s.constraint.date)) return { ok: false, field: 'constraint', message: SCHEDULING_DATE_INVALID };
  }
  if (s.deadline !== null && !inBounds(s.deadline)) return { ok: false, field: 'deadline', message: SCHEDULING_DATE_INVALID };
  return { ok: true };
}

/** Contrainte et date limite d'un élément (champs absents : aucune). */
export function schedulingOf(item: { constraintType?: ConstraintType | undefined; constraintDate?: string | undefined; deadline?: string | undefined }): TaskScheduling {
  return { constraint: item.constraintType ? { type: item.constraintType, date: item.constraintDate ?? null } : null, deadline: item.deadline ?? null };
}

/** Sens du manquement de `span` à sa contrainte : trop tôt, trop tard, ou tenue (`null`). Un jalon tient dans le jour de sa fin. */
export function constraintBreach(c: TaskConstraint | null, span: { start: string; end: string }): 'early' | 'late' | null {
  if (!c || c.date === null) return null;
  const edge = c.type === 'snet' || c.type === 'snlt' || c.type === 'mso' ? span.start : span.end;
  if ((c.type === 'snet' || c.type === 'fnet' || c.type === 'mso' || c.type === 'mfo') && edge < c.date) return 'early';
  if (isCeiling(c.type) && edge > c.date) return 'late';
  return null;
}

/** La fin prévue dépasse la date limite. */
export const deadlineMissed = (deadline: string | null, end: string): boolean => deadline !== null && end > deadline;
