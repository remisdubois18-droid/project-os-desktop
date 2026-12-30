/**
 * Marques d'une tâche dans un planning importé (D-1236 ; UC-06, UC-16) : jalon, tâche désactivée, demi-journées. Noyau pur.
 *
 * Project OS compte des jours entiers et place un jalon au soir de sa date (`link-timing.ts`). Microsoft Project compte des heures : un jalon peut
 * tomber le matin, une tâche peut aller d'un midi à un midi. Ce module dit ce qui change au passage ; l'aperçu de l'import l'écrit.
 */
import type { ImportSettings, ImportWarningCode } from '../contracts/api/imports';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { dueKeyOf } from '../domain/automation-dates';
import { formatDateFr } from '../domain/dates';
import { isMilestoneType, isPointMilestone } from '../domain/link-timing';
import type { CsvTable } from './csv';
import { DEFAULT_WORK_TIME } from './planning-links';
import { PLANNING_END_HEADER, PLANNING_START_HEADER } from './planning-return';

/** Ce que le fichier dit d'une tâche, en plus de ses colonnes ; dans l'ordre de `CsvTable.rows`. */
export interface PlanningMark {
  /** Jalon de durée nulle. */
  milestone?: true;
  /** Jalon qui tombe le matin : la journée est encore à faire. */
  morning?: true;
  /** Marquée jalon, mais avec une durée, en jours de travail du fichier. */
  milestoneDays?: number;
  /** Tâche désactivée dans l'outil : elle ne compte pas dans son planning. */
  inactive?: true;
  /** Tâche qui occupe plus de journées entières que sa durée. */
  halfDays?: { days: number; taken: number; from: string; to: string };
}

/** Tâche telle que les lectures de planning la donnent ; heures en `HH:MM`, absentes si le fichier n'en a pas. */
export interface MarkedTask {
  milestone: boolean;
  summary: boolean;
  inactive?: true | undefined;
  start: string | null;
  finish: string | null;
  startTime?: string | undefined;
  finishTime?: string | undefined;
  durationHours: number | null;
  /** Durée en temps écoulé (jours de 24 h) : jamais comparée à des jours de travail. */
  elapsed?: true | undefined;
}

/** Journée de travail du fichier ; à défaut, 8 h à 17 h avec une pause à midi. */
export interface PlanningDay {
  start?: string | undefined;
  end?: string | undefined;
  minutesPerDay?: number | undefined;
}

const NOON = 720;
const minutesOf = (time: string | undefined): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(time ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
/** « 13 h », « 8 h 30 ». */
const hourText = (time: string): string => `${Number(time.slice(0, 2))} h${time.slice(3) === '00' ? '' : ` ${time.slice(3)}`}`;
const daysText = (n: number): string => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${n >= 2 ? 'jours' : 'jour'}`;

/** Marques d'une tâche ; `null` : rien à dire. */
export function planningMark(t: MarkedTask, day: PlanningDay = {}): PlanningMark | null {
  const perDay = day.minutesPerDay ?? DEFAULT_WORK_TIME.minutesPerDay;
  const days = t.durationHours === null ? null : Math.round((t.durationHours * 6000) / perDay) / 100;
  const milestone = t.milestone && !t.summary;
  const lasting = milestone && days !== null && days > 0;
  const at = minutesOf(t.startTime);
  const till = minutesOf(t.finishTime);
  const half = t.summary || milestone || t.elapsed || !days ? null : halfDaysOf(t, days, day, perDay);
  const mark: PlanningMark = {
    ...(milestone && !lasting ? { milestone: true, ...(at !== null && at < NOON && (till === null || till < NOON) ? { morning: true as const } : {}) } : {}),
    ...(lasting ? { milestoneDays: days } : {}),
    ...(t.inactive ? { inactive: true } : {}),
    ...(half ? { halfDays: half } : {}),
  };
  return Object.keys(mark).length ? mark : null;
}

/**
 * Journées entières occupées par une tâche qui commence ou finit en cours de journée : sa durée, plus la part de son premier et de son dernier jour
 * qu'elle laisse libre. Rien quand le calcul ne tombe pas juste (autre horaire, travail interrompu) : mieux vaut se taire que se tromper.
 */
function halfDaysOf(t: MarkedTask, days: number, day: PlanningDay, perDay: number): PlanningMark['halfDays'] | null {
  const from = minutesOf(t.startTime);
  const to = minutesOf(t.finishTime);
  if (from === null || to === null || !t.start || !t.finish) return null;
  const opens = minutesOf(day.start) ?? 480;
  const closes = minutesOf(day.end) ?? 1020;
  if (closes <= opens) return null;
  const pause = opens < NOON && closes > NOON ? Math.max(0, closes - opens - perDay) : 0;
  /** Part de la journée de travail passée à cette heure. */
  const passed = (at: number) => {
    const t0 = Math.min(Math.max(at, opens), closes);
    return Math.min(1, Math.max(0, t0 - opens - Math.min(Math.max(0, t0 - NOON), pause)) / perDay);
  };
  const exact = days + passed(from) + (1 - passed(to));
  const taken = Math.round(exact);
  const civil = Math.round((Date.parse(t.finish) - Date.parse(t.start)) / 86_400_000) + 1;
  if (Math.abs(exact - taken) > 0.05 || taken > civil || taken <= Math.ceil(days - 0.01)) return null;
  return { days, taken, from: t.startTime!, to: t.finishTime! };
}

const YES = /^(oui|yes|1|true|vrai)$/i;

/** Marques des tâches d'un MPX : jalon (champ 81) de durée nulle (champ 40) ; le format n'a ni tâche désactivée, ni heure gardée. */
export function mpxMarks(tasks: { fieldIds: readonly number[]; table: { rows: readonly { cells: readonly string[] }[] } }): (PlanningMark | null)[] | undefined {
  const at = tasks.fieldIds.indexOf(81);
  if (at < 0) return undefined;
  const duration = tasks.fieldIds.indexOf(40);
  return tasks.table.rows.map((r) => (YES.test((r.cells[at] ?? '').trim()) && (duration < 0 || /^(0([.,]0+)?\s*\D*)?$/.test((r.cells[duration] ?? '').trim())) ? { milestone: true } : null));
}

/* ------------------------------------------------------------------------------------------------------------ Type des jalons */

/** Choix « Type des jalons » de l'import ; absent : aucun jalon dans le fichier, ou rien à choisir. */
export interface MilestoneChoice {
  /** Jalons lus dans le fichier. */
  count: number;
  /** Type retenu ; `null` : repris comme les autres tâches. */
  type: ObjectTypeDef | null;
  /** Type proposé d'office : le premier type « jalon » de la méthode ; `null` : la méthode n'en a pas. */
  proposed: ObjectTypeDef | null;
  /** Types qui n'ont qu'une date, seuls à pouvoir porter un jalon. */
  types: ObjectTypeDef[];
}

/** Types qui peuvent porter un jalon : une seule date, et une place dans le Planning (sinon les tâches liées suivraient un jalon qu'on ne voit pas). */
function milestoneTypes(def: MethodDefinition): ObjectTypeDef[] {
  const shown = new Set(def.views.filter((v) => v.kind === 'timeline').flatMap((v) => v.typeKeys));
  return def.objectTypes.filter((t) => isMilestoneType(def, t.key) && dueKeyOf(t) !== null && (shown.size === 0 || shown.has(t.key)));
}

export function milestoneChoice(def: MethodDefinition, type: ObjectTypeDef, marks: CsvTable['planningMarks'], settings: Pick<ImportSettings, 'milestoneTypeKey'>): MilestoneChoice | null {
  const count = (marks ?? []).filter((m) => m?.milestone).length;
  if (count === 0 || isMilestoneType(def, type.key)) return null;
  const types = milestoneTypes(def);
  const points = types.filter((t) => isPointMilestone(def, t.key));
  // Un type que la méthode nomme « Jalon » passe avant une mise en production.
  return { count, types, type: types.find((t) => t.key === settings.milestoneTypeKey) ?? null, proposed: points.find((t) => /jalon/i.test(t.label)) ?? points[0] ?? null };
}

/** Champ d'un jalon qui reçoit une colonne associée à un champ du type importé : même rôle (description, personne…), jamais une date. */
export function sameRoleField(from: ObjectTypeDef, to: ObjectTypeDef, fieldKey: string): ObjectTypeDef['fields'][number] | undefined {
  const source = from.fields.find((f) => f.key === fieldKey);
  const roles = Object.entries(from.roles ?? {}).filter(([, key]) => key === fieldKey).map(([role]) => role);
  for (const role of roles) {
    const key = (to.roles as Record<string, unknown> | undefined)?.[role];
    const f = to.fields.find((x) => x.key === key && !x.formula && x.type === source?.type);
    if (f && f.type !== 'date') return f;
  }
  return undefined;
}

/* --------------------------------------------------------------------------------------------------- Ce que l'aperçu en dit */

interface MarkedRow {
  index: number;
  line: number;
  title: string;
  status: string;
  /** Élément de la ligne placé au soir d'une seule date (`isMilestoneType` de son type). */
  point?: boolean;
  warnings: string[];
  warningDetails: { code: ImportWarningCode; message: string }[];
}

const KEPT = new Set(['create', 'update', 'unchanged']);

/** Avertissements des lignes gardées sur ce que les journées entières changent à leur tâche. */
export function warnWholeDays(rows: readonly MarkedRow[], table: CsvTable, withLinks: boolean): void {
  const marks = table.planningMarks;
  const [startAt, endAt] = [table.headers.indexOf(PLANNING_START_HEADER), table.headers.indexOf(PLANNING_END_HEADER)];
  const day = (i: number, column: number) => (column < 0 ? '' : (table.rows[i]?.cells[column] ?? '').trim());
  const warn = (row: MarkedRow, message: string) => {
    row.warningDetails.push({ code: 'method_rule', message });
    row.warnings = row.warningDetails.map((w) => w.message);
  };
  const rowOfKey = new Map((table.planningLinks ?? []).map((l, i) => [l.key, i] as const));
  rows.forEach((row, i) => {
    if (!KEPT.has(row.status)) return;
    const mark = marks?.[i];
    if (mark?.milestone && !row.point) return warn(row, 'Jalon dans le fichier : repris comme une tâche d’un jour. La tâche qui le suit commencera le jour de travail suivant.');
    if (mark?.milestoneDays) warn(row, `Marquée « Jalon » dans le fichier, mais elle dure ${daysText(mark.milestoneDays)} : reprise comme une tâche.`);
    if (row.point) return;
    if (mark?.halfDays) {
      const h = mark.halfDays;
      warn(row, `Dure ${daysText(h.days)} dans le fichier, du ${formatDateFr(day(i, startAt))} à ${hourText(h.from)} au ${formatDateFr(day(i, endAt))} à ${hourText(h.to)}. Project OS compte des jours entiers : elle en occupe ${h.taken}.`);
    }
    if (!withLinks) return;
    // Deux tâches qui se suivent dans la même journée : l'une des deux moitiés prendra un jour entier.
    const before = (table.planningLinks?.[i]?.predecessors ?? []).flatMap((p) => {
      const j = p.type === 'fs' && p.lagDays !== null && Math.round(p.lagDays) === 0 ? rowOfKey.get(p.key) : undefined;
      return j !== undefined && j !== i && rows[j] && KEPT.has(rows[j]!.status) && !rows[j]!.point && !marks?.[j]?.milestone && day(j, endAt) !== '' && day(j, endAt) === day(i, startAt) ? [rows[j]!.title] : [];
    });
    if (before.length) warn(row, `Commence le ${formatDateFr(day(i, startAt))}, le jour où finit « ${before[0]!.slice(0, 120)} ». Project OS compte des jours entiers : « Recalculer le planning » la repoussera au jour de travail suivant.`);
  });
}

/**
 * Lien qui part d'un jalon tombé le matin (jalon de démarrage), ou suivi le jour même : Project OS le place au soir de sa date, la tâche suivante
 * commencerait un jour trop tard. Ces liens reçoivent un jour de moins (`planImportLinks`). `from` : index de la ligne qui suit ; `to` : celle du jalon.
 */
export function followsThatDay(rows: readonly MarkedRow[], table: CsvTable): (from: number, to: number, type: string) => boolean {
  const [startAt, endAt] = [table.headers.indexOf(PLANNING_START_HEADER), table.headers.indexOf(PLANNING_END_HEADER)];
  return (from, to, type) => {
    const mark = table.planningMarks?.[to];
    if (!mark?.milestone || !rows[to]?.point || rows[from]?.point) return false;
    if (mark.morning) return true;
    const day = endAt < 0 ? '' : (table.rows[to]?.cells[endAt] ?? '').trim();
    return (type === 'fs' || type === 'ss') && day !== '' && startAt >= 0 && (table.rows[from]?.cells[startAt] ?? '').trim() === day;
  };
}

