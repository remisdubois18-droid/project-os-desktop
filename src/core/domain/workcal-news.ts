/**
 * Jours de travail d'une personne changés par quelqu'un d'autre (D-136, D-1482) : lus dans les envois signés de l'équipe. Un changement défait depuis, ou que
 * la personne a repris elle-même, ne se dit plus. Noyau pur.
 */
import type { WorkcalNews, WorkcalPart, WorkcalRhythm } from '../contracts/api/workcal';
import { PART_TEXT, rhythmSummary } from '../journal/rhythm-text';
import { historySteps, textOf, type HistoryRow, type TeamWrite } from '../team/history';
import { formatDateFr } from './dates';

export const DAYS_TABLES = ['workcal_people', 'workcal_person_days', 'workcal_person_rhythms'] as const;

/** Inscrit par le module `team`. */
export const WORKDAYS_RIGHT_SERVICE = 'team.workdays';
export interface WorkdaysRight {
  /** La personne d'ici peut aussi noter les jours des autres. */
  mayWriteOthers: boolean;
  /** Administrateurs à qui le demander. */
  admins: string[];
}
/** `null` : pas d'équipe, rien n'est limité. */
export type WorkdaysRightOf = () => WorkdaysRight | null;

const isLive = (row: HistoryRow | null): row is HistoryRow => row !== null && (row.removed_at ?? null) === null;

function rhythmWords(text: string): string {
  try {
    return rhythmSummary(JSON.parse(text) as WorkcalRhythm).replace(/\d{4}-\d{2}-\d{2}/g, formatDateFr);
  } catch {
    return 'illisible';
  }
}

/** Ce que dit une ligne, tant qu'elle compte ; `null` : elle ne compte pas. */
function said(table: string, row: HistoryRow | null): string | null {
  if (!isLive(row)) return null;
  const from = formatDateFr(textOf(row, 'from_day'));
  if (table === 'workcal_person_rhythms') return `rythme à partir du ${from} : ${typeof row.rhythm === 'string' ? rhythmWords(row.rhythm) : 'celui de l’équipe'}`;
  const to = formatDateFr(textOf(row, 'to_day'));
  return `${row.kind === 'worked' ? 'jour travaillé' : 'absence'} ${from === to ? `du ${from}` : `du ${from} au ${to}`}${PART_TEXT[textOf(row, 'part') as WorkcalPart] ?? ''}`;
}

const personOf = (rowId: string): string => rowId.slice(rowId.indexOf(' ') + 1).split('|')[0]!;

interface Found {
  table: string;
  before: HistoryRow | null;
  after: HistoryRow | null;
  by: string;
  at: string;
  late: boolean;
}

/** `people` : identifiants des lignes de la personne. Un collègue par ligne, le plus récent d'abord. */
export function daysNews(writes: readonly TeamWrite[], people: ReadonlySet<string>, isSeen: (w: TeamWrite) => boolean): WorkcalNews[] {
  const found = new Map<string, Found>();
  const kept = new Map<string, HistoryRow | null>();
  for (const { write: w, before, after } of historySteps(writes)) {
    if (w.table === 'workcal_people' || !people.has(personOf(w.id))) continue;
    const id = `${w.table} ${w.id}`;
    kept.set(id, after);
    // La personne a réglé ce jour elle-même depuis : elle sait où il en est.
    if (w.mine) found.delete(id);
    else if (!isSeen(w)) found.set(id, { table: w.table, before: found.has(id) ? found.get(id)!.before : before, after, by: w.by, at: w.at, late: w.late });
  }
  // Renommée, la personne garde ses jours : la même absence, recopiée une première fois sous son nouveau nom, n'est pas un changement.
  const elsewhere = (id: string, text: string): boolean => [...kept].some(([other, row]) => personOf(other) !== personOf(id) && said(other.slice(0, other.indexOf(' ')), row) === text);
  const news = new Map<string, WorkcalNews>();
  for (const [id, f] of found) {
    const [was, now] = [said(f.table, f.before), said(f.table, f.after)];
    if (was === now || (f.before === null && now !== null && elsewhere(id, now))) continue;
    const one = news.get(f.by) ?? { by: f.by, at: f.at, late: false, added: [], removed: [] };
    if (now !== null) one.added.push(now);
    if (was !== null) one.removed.push(was);
    if (f.at >= one.at) one.at = f.at;
    one.late ||= f.late;
    news.set(f.by, one);
  }
  return [...news.values()].sort((a, b) => (a.at > b.at ? -1 : a.at < b.at ? 1 : 0));
}

export interface LastChange {
  by: string;
  at: string;
}
/** Dernier changement des jours de chaque personne, par identifiant de sa ligne, d'après les envois signés. */
export function lastDaysChanges(writes: readonly TeamWrite[]): Map<string, LastChange> {
  return new Map(historySteps(writes).map(({ write: w }) => [personOf(w.id), { by: w.by, at: w.at }]));
}
