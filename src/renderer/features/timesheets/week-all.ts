/**
 * Feuille de la semaine **tous projets** (BAO-4 étape 3, UC-18, D-274) — modèle, chargement et enregistrement du panneau de « Mon
 * travail » : une personne voit et saisit **ses** temps de la semaine sur tous ses projets actifs.
 *
 * Un projet devenu introuvable entre les deux lectures (`projects.list`, `timesheets.week`) est **omis sans être compté**. Les unités ne sont jamais converties ni additionnées entre elles. Le panneau ne vise
 * rien et ne saisit jamais pour une autre personne (`timesheets.set` n'a pas de paramètre de personne).
 */
import type { TimesheetPerson, TimesheetWeek, TimesheetWeekRow } from '../../../core/contracts/api/timesheets';
import { toIsoDate } from '../../../core/domain/dates';
import { projectWritable, readOnlyNote } from '../../../core/domain/project-writable';
import type { WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { formatAmount, roundAmount } from '../../../core/finance/format';
import { weekDays } from '../../../core/timesheets';
import { call, toApiError } from '../../api/client';
import { ensureLatest } from '../../api/load-generations';
import type { ProjectCache } from '../../api/project-cache';
import { loadCalendarsByProject } from '../../api/workcal';
import { dayTotal, draftChanges, entryAccess, rowTotal, type Draft, type DraftChanges } from './model';

/** Phrase fixe sous le titre du panneau et au guide (relecture R3-6) : elle ne dépend d'aucune donnée. */
export const WEEK_ALL_NOTE = 'Seuls vos temps des projets actifs sont montrés.';
export const WEEK_ALL_OPEN = 'Saisir mes temps de la semaine';
export const WEEK_ALL_CLOSE = 'Replier mes temps de la semaine';

/** Un projet de la feuille : sa semaine, et si la saisie y est offerte. */
export interface ProjectWeek {
  projectId: string;
  name: string;
  week: TimesheetWeek;
  /** Unité de charge de la méthode du projet (jamais convertie). */
  unit: string;
  /** Saisie offerte seulement si le projet se modifie. */
  access: { editable: boolean; reason: string | null };
  /** Jours de travail à appliquer à ce projet (jours portés par un prêt, sinon jours communs) ; `null` : non lus, rien n'est signalé. */
  calendars: WorkcalCalendars | null;
}

export interface WeekAll {
  days: string[];
  /** Soi dans la liste des personnes ; `null` : absent de la liste. */
  self: TimesheetPerson | null;
  projects: ProjectWeek[];
  /** Projets lus dont la méthode ne configure pas la charge. */
  notTracked: number;
  /** Projets de la liste dont la semaine n'a pas pu être lue (toute erreur autre que « introuvable »). */
  failed: number;
}

/** Saisie en cours, par projet. Gardée en mémoire de l'écran seulement : jamais écrite ailleurs (donnée personnelle). */
export type Drafts = ReadonlyMap<string, Draft>;
const NO_DRAFT: Draft = new Map();

/**
 * Lignes d'un projet : `shown` (dépliées par défaut) — la personne est en charge d'un élément ouvert, ou la ligne porte déjà un temps de
 * la semaine (quel que soit son état : les totaux le comptent) ; `others` — les autres éléments ouverts ; `closed` — terminés et annulés
 * sans temps de la semaine.
 */
export function groupRows(rows: readonly TimesheetWeekRow[]): { shown: TimesheetWeekRow[]; others: TimesheetWeekRow[]; closed: TimesheetWeekRow[] } {
  const isShown = (r: TimesheetWeekRow) => r.cells.length > 0 || (r.status === 'open' && r.inCharge === true);
  return {
    shown: rows.filter(isShown),
    others: rows.filter((r) => !isShown(r) && r.status === 'open'),
    closed: rows.filter((r) => !isShown(r) && r.status !== 'open'),
  };
}

/**
 * Cases d'un projet à enregistrer : rien pour un projet en lecture seule ; aucune note (les notes ne se saisissent pas ici : note
 * absente = inchangée).
 */
export function projectChanges(p: ProjectWeek, draft: Draft): DraftChanges {
  if (!p.access.editable) return { entries: [], invalid: [], invalidNotes: [], noteWithoutTime: [] };
  return draftChanges(p.week, draft);
}

/** Cases vidées qui portent une note enregistrée : retirer le temps retire aussi sa note — dit avant l'envoi. */
export function noteRemovals(p: ProjectWeek, changes: Pick<DraftChanges, 'entries'>): { ref: string; title: string; day: string }[] {
  return changes.entries.flatMap((e) => {
    if (e.quantity !== null) return [];
    const row = p.week.rows.find((r) => r.itemId === e.itemId);
    return row && row.cells.some((c) => c.day === e.day && c.note) ? [{ ref: row.ref, title: row.title, day: e.day }] : [];
  });
}

/**
 * Totaux **par unité** (d'un jour, ou de la semaine sans `day`), dans l'ordre des projets : deux projets de la même unité s'additionnent,
 * deux unités jamais. Seules les cases rendues comptent (un temps d'une autre unité, un élément non lu : ni rendus ni comptés).
 */
export function unitTotals(projects: readonly ProjectWeek[], drafts: Drafts, day?: string): { unit: string; total: number }[] {
  const out = new Map<string, number>();
  for (const p of projects) {
    const draft = drafts.get(p.projectId) ?? NO_DRAFT;
    const total = day === undefined ? p.week.rows.reduce((n, r) => n + rowTotal(r, p.week.days, draft), 0) : dayTotal(p.week.rows, day, draft);
    out.set(p.unit, roundAmount((out.get(p.unit) ?? 0) + total));
  }
  return [...out].map(([unit, total]) => ({ unit, total }));
}

/** « 7 h · 0,5 j » ; aucun projet : « — ». */
export function unitTotalsText(totals: readonly { unit: string; total: number }[]): string {
  return totals.length === 0 ? '—' : totals.map((t) => `${formatAmount(t.total)} ${t.unit}`).join(' · ');
}

/** « N projets ne suivent pas les temps » ; `null` s'il n'y en a aucun. */
export function notTrackedText(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? '1 projet ne suit pas les temps (sa méthode ne configure pas la charge).' : `${n} projets ne suivent pas les temps (leur méthode ne configure pas la charge).`;
}

/** « N projets n'ont pas pu être lus (erreur) », sans détail d'aucun projet ; `null` s'il n'y en a aucun. */
export function failedText(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? '1 projet n’a pas pu être lu (erreur).' : `${n} projets n’ont pas pu être lus (erreur).`;
}

/**
 * Le panneau a-t-il quelque chose à dire ? Non s'il n'y a aucun projet lu dont la méthode configure la charge, ou si aucun projet
 * ne se modifie **et** qu'aucun temps n'est saisi cette semaine. Un projet non lu pour une erreur est dit.
 */
export function somethingToSay(data: Pick<WeekAll, 'projects' | 'failed'>): boolean {
  if (data.failed > 0) return true;
  return data.projects.some((p) => p.access.editable || p.week.rows.some((r) => r.cells.length > 0));
}

/**
 * Lit la semaine qui contient `weekOf` : projets actifs (copies rendues retirées, comme « Mon
 * travail »), **un** `timesheets.week` par projet, puis **un seul** `workcal.get` pour tout le panneau. `isLatest` arrête un chargement
 * dépassé avant tout autre appel.
 */
export async function loadWeekAll(weekOf: string, isLatest: () => boolean = () => true, cache?: ProjectCache<TimesheetWeek>): Promise<WeekAll> {
  ensureLatest(isLatest);
  // F3D : une copie rendue sort de « Mon travail » (même règle que ses encarts) ; elle n'est ni lue ni comptée.
  // Ordre de lecture stable : par nom (l'ordre de `projects.list` suit la dernière modification, il changerait à chaque saisie).
  const listed = (await call('projects.list', { status: ['active'] }))
    .filter((p) => p.handedBack === undefined)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }) || (a.id < b.id ? -1 : 1));
  ensureLatest(isLatest);
  // La liste des personnes n'annonce pas ses changements : elle entre dans ce qui décide de relire (« moi », noms, « en charge »).
  const known = cache && JSON.stringify([weekOf, toIsoDate(new Date()), await Promise.all([call('people.list', undefined), call('profile.get')]).catch(() => cache.forgetAll())]);
  ensureLatest(isLatest);
  type Read = { kind: 'shown'; value: Omit<ProjectWeek, 'calendars'> } | { kind: 'omitted' | 'failed' | 'untracked' };
  const read = await Promise.all(
    listed.map(async (project): Promise<Read> => {
      ensureLatest(isLatest);
      let week: TimesheetWeek;
      try {
        const read = () => call('timesheets.week', { projectId: project.id, weekOf });
        // Seul le projet touché par une écriture est relu (D-621).
        week = await (cache ? cache.get(project.id, read, { key: known ?? '' }) : read());
      } catch (e) {
        // Projet devenu introuvable entre les deux lectures : omis, sans être compté.
        return { kind: toApiError(e).code === 'NOT_FOUND' ? 'omitted' : 'failed' };
      }
      if (!week.configured || week.unit === null) return { kind: 'untracked' };
      return { kind: 'shown', value: { projectId: project.id, name: project.name, week, unit: week.unit, access: entryAccess(projectWritable(project), readOnlyNote(project)) } };
    }),
  );
  // Droit d'écrire : ses propres temps ne demandent pas la Modification des temps (D-535, même règle que la rubrique « Temps »).
  const shown = read.flatMap((r) => (r.kind === 'shown' ? [r.value] : []));
  ensureLatest(isLatest);
  // Jours de travail : un seul appel pour tout le panneau (jours communs et jours portés par projet prêté) ; illisibles : rien de signalé.
  const calendars = shown.length > 0 ? await loadCalendarsByProject().catch(() => null) : null;
  const calendarsOf = (projectId: string): WorkcalCalendars | null => {
    if (!calendars) return null;
    return calendars.byProject.has(projectId) ? calendars.byProject.get(projectId)! : calendars.common;
  };
  return {
    days: shown[0]?.week.days ?? weekDays(weekOf),
    self: shown.find((p) => p.week.self !== null)?.week.self ?? null,
    projects: shown.map((p) => ({ ...p, calendars: calendarsOf(p.projectId) })),
    notTracked: read.filter((r) => r.kind === 'untracked').length,
    failed: read.filter((r) => r.kind === 'failed').length,
  };
}

export type SaveResult = { projectId: string; name: string; ok: true; cells: number } | { projectId: string; name: string; ok: false; message: string };

/**
 * Enregistre la semaine **projet par projet** : un `timesheets.set` par projet qui a des cases changées, avec la garde
 * `expectedPersonId` (jamais un choix de personne). Chaque projet est atomique ; il n'y a pas d'atomicité entre projets : l'échec d'un
 * projet n'arrête pas les suivants, et son message est gardé pour l'écran.
 */
export async function saveWeekAll(data: Pick<WeekAll, 'self' | 'projects'>, drafts: Drafts): Promise<SaveResult[]> {
  const self = data.self;
  if (!self) return [];
  const results: SaveResult[] = [];
  for (const p of data.projects) {
    const entries = projectChanges(p, drafts.get(p.projectId) ?? NO_DRAFT).entries;
    if (entries.length === 0) continue;
    try {
      const r = await call('timesheets.set', { projectId: p.projectId, entries, expectedPersonId: self.id });
      results.push({ projectId: p.projectId, name: p.name, ok: true, cells: r.written + r.removed });
    } catch (e) {
      results.push({ projectId: p.projectId, name: p.name, ok: false, message: toApiError(e).message });
    }
  }
  return results;
}

/** Après l'enregistrement : la saisie des projets enregistrés est vidée ; celle d'un projet en échec, ou non lu à ce moment, est gardée. */
export function draftsAfterSave(drafts: Drafts, results: readonly SaveResult[]): Drafts {
  const saved = new Set(results.filter((r) => r.ok).map((r) => r.projectId));
  return new Map([...drafts].filter(([projectId]) => !saved.has(projectId)));
}
