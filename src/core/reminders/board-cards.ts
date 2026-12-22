/**
 * Rappels des cartes du tableau (TL1B, UC-15 et UC-16 partiels ; D-66, D-69) : calcul pur, sans lecture ni écriture, posé
 * **à côté** de `compute.ts` qui ne change pas. Le Kanban est un outil facultatif : ses cartes en retard ou à échéance proche
 * ont leur propre groupe et ne sont comptées dans aucun nombre, retard ni rappel du projet. Une carte n'est retenue que si
 * aucun calcul du projet ne la lit déjà (type sans étapes, sans échéance de tâche, ni jalon, réunion ou décision) : elle n'est
 * donc jamais comptée deux fois. Le retard est la règle unique de `cardDatePassedIds` (TL1) ; l'échéance proche s'y ajoute.
 * Aucune horloge : « aujourd'hui » est un paramètre.
 */
import { withProjectCode } from '../domain/qualified-ref';
import { BOARD_LEAD_DAYS, type BoardLeadDays } from '../contracts/api/shell';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { cardHasDoneBox } from '../domain/board-done';
import { cardDatePassedIds } from '../domain/card-dates';
import { lateCount } from '../domain/checklist-cases';
import { dayNumber, isIsoDate } from '../domain/dates';
import { findType, roleDate } from '../domain/method-model';
import { plural } from '../domain/text';
import { assigneeOf, reminderWork, resolveCalendarOf, type CalendarOfPerson, type ReminderLine } from './compute';

/** Avances proposées pour « Me prévenir » : la liste fermée du contrat `shell.*`. */
export { BOARD_LEAD_DAYS, type BoardLeadDays };
/** Même horizon que les échéances proches du projet (`SOON_DAYS`). */
export const DEFAULT_BOARD_LEAD: BoardLeadDays = 3;

/** Toute valeur hors liste (négatif, décimal, texte, `null`…) est ramenée au défaut, sans erreur. */
export function normalizeBoardLead(value: unknown): BoardLeadDays {
  return (BOARD_LEAD_DAYS as readonly unknown[]).includes(value) ? (value as BoardLeadDays) : DEFAULT_BOARD_LEAD;
}

export type BoardCardGroupKey = 'overdue' | 'soon';

export interface BoardCardProject {
  id: string;
  name: string;
  code?: string | null;
  definition: MethodDefinition;
  /** Les cartes du projet ; seules les cartes retenues sont lues (voir `boardCardItems`). */
  items: readonly Item[];
  /** Cartes cochées « Terminé » ; `null` : marque non lisible ou pas encore chargée, jamais prise pour « aucune cochée ». */
  doneIds: ReadonlySet<string> | null;
  /** Copie partielle reçue (lecture seule) : jamais de rappel. */
  copy?: boolean;
  /**
   * Calendrier de travail de la personne nommée responsable de la carte, sinon de l'équipe (CAL-e), lu par le chargeur : il voyage avec les cartes pour
   * que le centre et la notification comptent pareil. Absent : le départ (lundi à vendredi) ; `null` : jours de travail non lus, jours du calendrier.
   */
  calendarOf?: CalendarOfPerson | null;
}

export interface BoardCardReminders {
  groups: { key: BoardCardGroupKey; lines: ReminderLine[] }[];
  counts: Record<BoardCardGroupKey, number>;
  total: number;
  /** Projets ayant des cartes datées dont la marque « Terminé » n'est pas lue : leurs cartes ne sont pas rappelées. */
  skippedDone: number;
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

function byDateThenRef(a: ReminderLine, b: ReminderLine): number {
  if (a.date !== b.date) return (a.date ?? '9999') < (b.date ?? '9999') ? -1 : 1;
  return REF_ORDER.compare(a.ref ?? '', b.ref ?? '');
}

/** La carte est-elle de celles que le Kanban rappelle à part (type, sans le contrôle de la date) ? */
function isBoardCardType(def: MethodDefinition, typeKey: string): boolean {
  const type = findType(def, typeKey);
  if (!type || !cardHasDoneBox(def, typeKey)) return false;
  if (type.roles?.due) return false; // une échéance de tâche est déjà lue par les rappels du projet
  return !type.traits.some((t) => t === 'milestone' || t === 'meeting' || t === 'decision');
}

/**
 * Cartes retenues et datées d'un projet, réduites à ce que le calcul lit : la référence, le titre et la date
 * (les autres champs sont retirés ; le responsable est gardé quand il est écrit : ses jours de travail comptent, CAL-e). Supprimées, copies et dates invalides sont exclues. Le chargeur ne lit la marque
 * « Terminé » que si cette liste n'est pas vide.
 */
export function boardCardItems(def: MethodDefinition, items: readonly Item[]): Item[] {
  const out: Item[] = [];
  for (const i of items) {
    if (i.deletedAt || i.copy || !isBoardCardType(def, i.typeKey)) continue;
    const type = findType(def, i.typeKey);
    const date = roleDate(type, i.fields, 'date');
    if (date === null) continue;
    const key = type?.roles?.date;
    if (!key) continue;
    const who = assigneeOf(def, i);
    const whoKey = type?.roles?.assignee;
    out.push({ ...i, fields: { [key]: date, ...(who !== null && whoKey ? { [whoKey]: who } : {}) } });
  }
  return out;
}

/**
 * « En retard » est la règle de dates de `cardDatePassedIds` (inchangée). « Me prévenir » et « en retard de N jours » comptent en jours de travail de
 * la personne nommée responsable de la carte, sinon de l'équipe (CAL-e, D-162) : `calendarOf` (sinon celui du projet chargé) absent, le départ ; `null`, les jours du calendrier.
 */
export function computeBoardCardReminders(projects: readonly BoardCardProject[], today: string, leadDays: BoardLeadDays | number, calendarOf?: CalendarOfPerson | null): BoardCardReminders {
  const lead = normalizeBoardLead(leadDays);
  const lines: Record<BoardCardGroupKey, ReminderLine[]> = { overdue: [], soon: [] };
  let skippedDone = 0;
  if (isIsoDate(today)) {
    const base = dayNumber(today);
    for (const p of projects) {
      if (p.copy) continue;
      const cards = boardCardItems(p.definition, p.items);
      if (cards.length === 0) continue;
      const calOf = resolveCalendarOf(calendarOf !== undefined ? calendarOf : p.calendarOf);
      if (p.doneIds === null) {
        skippedDone++;
        continue;
      }
      const type = (i: Item) => findType(p.definition, i.typeKey);
      const late = cardDatePassedIds(p.definition, cards, today, p.doneIds, true, new Set());
      for (const i of cards) {
        if (p.doneIds.has(i.id)) continue;
        const date = roleDate(type(i), i.fields, 'date');
        if (date === null) continue;
        const days = dayNumber(date) - base;
        const work = calOf ? reminderWork(calOf(assigneeOf(p.definition, i)), today, date) : undefined;
        const ahead = work ? work.after : days;
        const group: BoardCardGroupKey | null = late.has(i.id) ? 'overdue' : days >= 0 && ahead <= lead ? 'soon' : null;
        if (group) lines[group].push({ group, projectId: p.id, projectName: p.name, ...withProjectCode(p), itemId: i.id, ref: i.ref, title: i.title, date, days, phaseKey: null, ...(work ? { work } : {}) });
      }
    }
  }
  for (const key of ['overdue', 'soon'] as const) lines[key].sort(byDateThenRef);
  const counts = { overdue: lines.overdue.length, soon: lines.soon.length };
  return {
    groups: [
      { key: 'overdue', lines: lines.overdue },
      { key: 'soon', lines: lines.soon },
    ],
    counts,
    total: counts.overdue + counts.soon,
    skippedDone,
  };
}

/* ------------------------------------------------------------------------------------------------ Cases en retard (T7, étape 11 bis) */

/** Une carte lue avec les échéances de ses cases non cochées (`checklist.counts` → `dues`) ; jamais le texte d'une case. */
export interface CaseCard {
  id: string;
  ref: string | null;
  title: string;
  dues: readonly string[];
}

export interface CaseCardProject {
  id: string;
  name: string;
  code?: string | null;
  /** Cartes ni terminées, ni archivées, ni supprimées (le chargeur les a déjà écartées). */
  cards: readonly CaseCard[];
}

export interface CaseLine {
  /** Ligne réutilisable par `lineRoute` (ouvre la carte). `date` : la plus ancienne échéance de case passée. */
  line: ReminderLine;
  /** Nombre de cases en retard sur la carte. */
  late: number;
}

export interface CaseReminders {
  lines: CaseLine[];
  /** Nombre de cartes ayant au moins une case en retard (une ligne par carte). */
  total: number;
}

/** « 1 case en retard », « 3 cases en retard ». */
export const caseLateLabel = (n: number): string => `${plural(n, 'case', 'cases')} en retard`;

/**
 * Lignes « case » du groupe « Cartes du tableau » : une ligne par carte ayant une case non cochée dont l'échéance est passée.
 * Pure, sans horloge (`today` injecté). Séparée de `computeBoardCardReminders`, dont les nombres (et donc la notification de
 * bureau) ne changent pas : ces lignes n'entrent dans aucun nombre du projet.
 */
export function computeCaseReminders(projects: readonly CaseCardProject[], today: string): CaseReminders {
  const lines: CaseLine[] = [];
  if (isIsoDate(today)) {
    const base = dayNumber(today);
    for (const p of projects) {
      for (const c of p.cards) {
        const late = lateCount(c.dues, today);
        if (late === 0) continue;
        const oldest = [...c.dues].filter((d) => isIsoDate(d) && d < today).sort()[0] ?? null;
        lines.push({
          late,
          line: { group: 'overdue', projectId: p.id, projectName: p.name, ...withProjectCode(p), itemId: c.id, ref: c.ref, title: c.title, date: oldest, days: oldest === null ? null : dayNumber(oldest) - base, phaseKey: null },
        });
      }
    }
  }
  lines.sort((a, b) => byDateThenRef(a.line, b.line));
  return { lines, total: lines.length };
}
