/**
 * Marques d'une tâche dans un planning importé (D-1236 ; UC-06, UC-16) : jalon, tâche désactivée, demi-journées. Noyau pur.
 *
 * Project OS compte des demi-journées (D-1368) et place un jalon au soir de sa date (`link-timing.ts`). Microsoft Project compte des heures : un jalon
 * peut tomber le matin, une tâche peut durer deux heures. Ce module dit ce qui change au passage ; l'aperçu de l'import l'écrit.
 */
import type { ImportSettings, ImportWarningCode } from '../contracts/api/imports';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { dueKeyOf } from '../domain/automation-dates';
import { WHOLE_DAYS, type DayHalves } from '../domain/day-halves';
import { formatDateFr } from '../domain/dates';
import { isMilestoneType, isPointMilestone } from '../domain/link-timing';
import type { CsvTable } from './csv';
import type { Interruption } from './mspdi-calendars';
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
  /** Tâche qui occupe plus de place que sa durée : `taken` journées, `halved` une fois comptée en demi-journées (D-1368). */
  halfDays?: { days: number; taken: number; halved: number; from: string; to: string };
  /** Tâche arrêtée puis reprise dans l'outil (D-1526) : `days` jours de travail en tout, arrêts exclus. */
  interrupted?: Interruption & { days: number };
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
  interrupted?: Interruption | undefined;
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
  const interrupted = t.interrupted && days && !t.summary && !milestone ? { days, ...t.interrupted } : null;
  const half = t.summary || milestone || t.elapsed || !days || interrupted ? null : placeOf(t, days, day, perDay);
  const mark: PlanningMark = {
    ...(milestone && !lasting ? { milestone: true, ...(at !== null && at < NOON && (till === null || till < NOON) ? { morning: true as const } : {}) } : {}),
    ...(lasting ? { milestoneDays: days } : {}),
    ...(t.inactive ? { inactive: true } : {}),
    ...(half && days && half.taken > Math.ceil(days - 0.01) ? { halfDays: { days, taken: half.taken, halved: half.taken - (half.halves.start ? 0.5 : 0) - (half.halves.end ? 0.5 : 0), from: t.startTime!, to: t.finishTime! } } : {}),
    ...(interrupted ? { interrupted } : {}),
  };
  return Object.keys(mark).length ? mark : null;
}

/**
 * Demi-journées que disent les heures du fichier (D-1368) : début l'après-midi, fin à midi, jalon à midi. `null` : le fichier ne dit pas ses heures, ou la
 * tâche n'en a pas (parente, durée écoulée).
 */
export function fileHalves(t: MarkedTask, day: PlanningDay = {}): DayHalves | null {
  const at = minutesOf(t.startTime);
  const till = minutesOf(t.finishTime) ?? at;
  if (at === null || till === null || t.summary || t.elapsed || t.durationHours === null) return null;
  const perDay = day.minutesPerDay ?? DEFAULT_WORK_TIME.minutesPerDay;
  // Une tâche qui finit à midi est suivie d'un jalon à midi, ou à la reprise.
  if (t.milestone && t.durationHours === 0) return { start: false, end: till >= NOON && till <= NOON + 60 };
  return placeOf(t, (t.durationHours * 60) / perDay, day, perDay)?.halves ?? WHOLE_DAYS;
}

/**
 * Journées qu'occupe une tâche qui commence ou finit en cours de journée, et ce qu'elle en laisse : le matin du premier jour, l'après-midi du dernier. Rien
 * quand le calcul ne tombe pas juste (autre horaire, travail interrompu) : mieux vaut se taire que se tromper.
 */
function placeOf(t: MarkedTask, days: number, day: PlanningDay, perDay: number): { taken: number; halves: DayHalves } | null {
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
  const [before, after] = [passed(from), 1 - passed(to)];
  const exact = days + before + after;
  const taken = Math.round(exact);
  const civil = Math.round((Date.parse(t.finish) - Date.parse(t.start)) / 86_400_000) + 1;
  if (Math.abs(exact - taken) > 0.05 || taken > civil || taken < 1) return null;
  // Une moitié est libre quand tout ce qui précède (ou suit) la pause de midi l'est, même si le matin et l'après-midi n'ont pas la même durée. Un horaire
  // d'un seul tenant, avant ou après midi, n'a pas de moitiés.
  const morning = passed(NOON);
  const cut = morning > 0.2 && morning < 0.8;
  const halves = { start: cut && before > morning - 0.05, end: cut && after > 1 - morning - 0.05 };
  // Deux moitiés libres sur un même jour (de 11 h à 14 h) : la tâche tient la journée.
  return { taken, halves: taken === 1 && halves.start && halves.end ? WHOLE_DAYS : halves };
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
  /** Demi-journées de l'élément après l'import, si le planning du fichier les donne et qu'elles sont reprises (D-1368). */
  halves?: DayHalves;
  warnings: string[];
  warningDetails: { code: ImportWarningCode; message: string }[];
}

const KEPT = new Set(['create', 'update', 'unchanged']);

/** Tâche interrompue dans le fichier (D-1526) : où, combien elle dure, et ce qu'en fait Project OS. */
function interruptedText(x: NonNullable<PlanningMark['interrupted']>, start: string, end: string): string {
  const stops = (x.stops ?? []).map((s) => (s.from === s.to ? `le ${formatDateFr(s.from)}` : `du ${formatDateFr(s.from)} au ${formatDateFr(s.to)}`));
  const shown = stops.length > 3 ? `${stops.slice(0, 2).join(', ')} et ${stops.length - 2} autres fois` : stops.length > 1 ? `${stops.slice(0, -1).join(', ')} et ${stops.at(-1)}` : stops[0];
  const said = `Tâche interrompue dans le fichier${shown ? ` ${shown}` : ''} : elle y dure ${daysText(x.days)}${shown || !x.taken ? '' : `, sur une période de ${daysText(x.taken)} de travail`}.`;
  return `${said} Project OS la reprend d’un seul tenant, du ${formatDateFr(start)} au ${formatDateFr(end)}.`;
}

/** Avertissements des lignes gardées sur ce que les journées (ou les demi-journées, reprises avec les dates imposées) changent à leur tâche. */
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
    if (mark?.interrupted) warn(row, interruptedText(mark.interrupted, day(i, startAt), day(i, endAt)));
    if (mark?.halfDays) {
      const h = mark.halfDays;
      const taken = row.halves ? h.halved : h.taken;
      if (taken > (row.halves ? Math.ceil(h.days * 2 - 0.01) / 2 : Math.ceil(h.days - 0.01))) warn(row, `Dure ${daysText(h.days)} dans le fichier, du ${formatDateFr(day(i, startAt))} à ${hourText(h.from)} au ${formatDateFr(day(i, endAt))} à ${hourText(h.to)}. Project OS compte des ${row.halves ? 'demi-journées' : 'jours entiers'} : elle ${row.halves ? `occupe ${daysText(taken)}` : `en occupe ${taken}`}.`);
    }
    if (!withLinks) return;
    // Deux tâches qui se suivent dans la même journée : l'une des deux prendra le jour entier, sauf si l'une finit à midi et que l'autre reprend après.
    const before = (table.planningLinks?.[i]?.predecessors ?? []).flatMap((p) => {
      const j = p.type === 'fs' && p.lagDays !== null && Math.round(p.lagDays) === 0 ? rowOfKey.get(p.key) : undefined;
      return j !== undefined && j !== i && rows[j] && KEPT.has(rows[j]!.status) && !rows[j]!.point && !marks?.[j]?.milestone && day(j, endAt) !== '' && day(j, endAt) === day(i, startAt) && !(rows[j]!.halves?.end && row.halves?.start) ? [rows[j]!.title] : [];
    });
    if (before.length) warn(row, `Commence le ${formatDateFr(day(i, startAt))}, le jour où finit « ${before[0]!.slice(0, 120)} ». Project OS compte des ${row.halves ? 'demi-journées' : 'jours entiers'} : « Recalculer le planning » la repoussera ${row.halves ? 'à la demi-journée suivante' : 'au jour de travail suivant'}.`);
  });
}

/**
 * Lien qui part d'un jalon tombé le matin (jalon de démarrage), ou suivi le jour même : Project OS le place au soir de sa date, la tâche suivante
 * commencerait un jour trop tard. Ces liens reçoivent un jour de moins (`planImportLinks`). `from` : index de la ligne qui suit ; `to` : celle du jalon.
 * Suivi le jour même avec un décalage déjà négatif, le jalon est au soir dans le fichier aussi, comme dans celui que Project OS écrit : rien à retirer,
 * sinon le lien perdrait un jour à chaque aller et retour (D-1468).
 */
export function followsThatDay(rows: readonly MarkedRow[], table: CsvTable): (from: number, to: number, type: string, lagDays?: number) => boolean {
  const [startAt, endAt] = [table.headers.indexOf(PLANNING_START_HEADER), table.headers.indexOf(PLANNING_END_HEADER)];
  return (from, to, type, lagDays = 0) => {
    const mark = table.planningMarks?.[to];
    // Jalon repris à midi (D-1368) : la tâche qui le suit commence l'après-midi, sans rien retirer.
    if (!mark?.milestone || !rows[to]?.point || rows[from]?.point || rows[to]?.halves?.end) return false;
    if (mark.morning) return true;
    if (lagDays < 0) return false;
    const day = endAt < 0 ? '' : (table.rows[to]?.cells[endAt] ?? '').trim();
    return (type === 'fs' || type === 'ss') && day !== '' && startAt >= 0 && (table.rows[from]?.cells[startAt] ?? '').trim() === day;
  };
}

