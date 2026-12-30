/**
 * Programme d'un événement (D-1110, D-1111) : une grille par jour, une colonne par salle, une ligne par heure où quelque chose commence ou finit.
 * Calcul pur sur les éléments du projet. L'horaire est un texte : ce qui ne se lit pas est rangé à part, jamais deviné.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, isIsoDate } from '../domain/dates';
import { readHours, type HoursSpan } from '../domain/hours-text';
import { findState, findWorkflow, stateCategory } from '../domain/method-model';
import { foldText } from '../domain/text';
import type { ProgrammeConfig } from './config';

export const NO_ROOM = 'Salle à fixer';

export interface Moment {
  id: string;
  ref: string;
  title: string;
  stateLabel: string | null;
  /** Pas encore confirmé : premier statut de la méthode. */
  draft: boolean;
  date: string | null;
  hours: string | null;
  span: HoursSpan | null;
  room: string | null;
  speaker: string | null;
  /** Références des temps qui prennent la même salle, ou la même personne, au même moment. */
  roomClash: string[];
  speakerClash: string[];
}
export interface GridCell {
  room: string;
  /** Rang de la première ligne, et nombre de lignes tenues. */
  row: number;
  rows: number;
  moments: Moment[];
}
export interface ProgrammeDay {
  date: string;
  rooms: string[];
  /** Heure de chaque ligne, en minutes. */
  times: number[];
  cells: GridCell[];
  /** Ce jour-là, sans heure lisible. */
  untimed: Moment[];
}
export interface ProgrammeOverview {
  moments: Moment[];
  days: ProgrammeDay[];
  undated: Moment[];
  clashes: number;
}

const textOf = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim() : null);
const byRef = (a: { ref: string }, b: { ref: string }) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });
/** Sans fin écrite, un temps ne tient que sa première minute. */
const endOf = (s: HoursSpan) => s.end ?? s.start + 1;
const slotsOf = (s: HoursSpan) => s.slots ?? [{ start: s.start, end: endOf(s) }];
/** `later` : minutes entre le jour de l'un et celui de l'autre. Une séance « 22 h – 2 h » tient encore la salle le lendemain à 1 h (D-1260). */
const meet = (a: HoursSpan, b: HoursSpan, later: number) => slotsOf(a).some((x) => slotsOf(b).some((y) => x.start < y.end + later && y.start + later < x.end));
const DAY = 24 * 60;

/** Une civilité seule (« M. et Mme Roux ») n'est pas un nom. */
const CIVILITY = /^(?:m|mm|mr|mme|mmes|mlle|dr|pr|me)\.?$/;
/** Ce qui est écrit dans un champ, morceau par morceau : « Alix Noir, Bruno », « Alix et Bruno ». `rank` : nombre de virgules ou de barres avant. */
function namesIn(text: string): { name: string; rank: number; alone: boolean }[] {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .split(';')
    .flatMap((part) => {
      const said = part.split(/[,/]/).filter((p) => p.trim());
      // « Alix Noir, chargée de mission » : sans majuscule, ce qui suit la virgule dit un métier.
      return said.flatMap((piece, rank) =>
        piece
          .split(/[&+]|\s(?:et|avec)\s/i)
          .map((p) => p.replace(/\s+/g, ' ').trim())
          .flatMap((p) => (p && !CIVILITY.test(foldText(p)) && (rank === 0 || /^\p{Lu}/u.test(p)) ? [{ name: foldText(p), rank, alone: said.length === 1 }] : [])),
      );
    });
}
/**
 * Une même personne dans les deux champs. Après une virgule vient un autre nom ou un service (« Alix Noir, Service Achats ») : le même
 * morceau n'y compte que s'il est en tête d'un des deux champs. Un mot seul en tête des deux (« Noir, Alix » et « Noir, Bruno ») ne suffit pas.
 */
function sharePerson(a: string, b: string): boolean {
  if (foldText(a) === foldText(b)) return true;
  const other = namesIn(b);
  return namesIn(a).some((x) => other.some((y) => x.name === y.name && (x.rank === 0 || y.rank === 0) && (x.name.includes(' ') || x.alone || y.alone || x.rank !== y.rank)));
}

/** Lignes tenues par les temps d'une salle ; ceux qui se chevauchent partagent la même case. */
function cellsOf(room: string, moments: readonly Moment[], times: readonly number[]): GridCell[] {
  const cells: (GridCell & { until: number })[] = [];
  for (const m of [...moments].sort((a, b) => a.span!.start - b.span!.start || byRef(a, b))) {
    const row = times.indexOf(m.span!.start);
    const next = times.findIndex((t) => t >= endOf(m.span!));
    const until = Math.max(row + 1, m.span!.end === null ? row + 1 : next < 0 ? times.length : next);
    const last = cells.at(-1);
    if (last && row < last.until) {
      last.moments.push(m);
      last.until = Math.max(last.until, until);
      last.rows = last.until - last.row;
    } else cells.push({ room, row, rows: until - row, until, moments: [m] });
  }
  return cells.map(({ until: _until, ...cell }) => cell);
}

export function programmeOverview(def: MethodDefinition, config: ProgrammeConfig, items: readonly Item[]): ProgrammeOverview {
  const workflow = findWorkflow(def, config.typeKey);
  const rooms = new Map<string, string>();
  const moments = items
    .filter((i) => i.typeKey === config.typeKey && !i.deletedAt && i.copy !== true && stateCategory(def, i.typeKey, i.state) !== 'cancelled')
    .sort(byRef)
    .map((i): Moment => {
      const date = i.fields[config.dateField];
      const hours = config.hoursField ? textOf(i.fields[config.hoursField]) : null;
      const written = config.placeField ? textOf(i.fields[config.placeField]) : null;
      // « Salle 2 » et « salle 2 » sont une seule colonne, sous la première écriture.
      const room = written && (rooms.get(foldText(written)) ?? written);
      if (room) rooms.set(foldText(room), room);
      return {
        id: i.id,
        ref: i.ref,
        title: i.title,
        stateLabel: findState(workflow, i.state)?.label ?? null,
        draft: stateCategory(def, i.typeKey, i.state) === 'todo',
        date: isIsoDate(date) ? date : null,
        hours,
        span: readHours(hours),
        room,
        speaker: config.speakerField ? textOf(i.fields[config.speakerField]) : null,
        roomClash: [],
        speakerClash: [],
      };
    });
  const timed = moments.filter((m) => m.date && m.span);
  let clashes = 0;
  for (const [n, a] of timed.entries())
    for (const b of timed.slice(n + 1)) {
      const days = dayNumber(b.date!) - dayNumber(a.date!);
      if (Math.abs(days) > 1 || !meet(a.span!, b.span!, days * DAY)) continue;
      const sameRoom = a.room !== null && a.room === b.room;
      const sameSpeaker = a.speaker !== null && b.speaker !== null && sharePerson(a.speaker, b.speaker);
      if (sameRoom) {
        a.roomClash.push(b.ref);
        b.roomClash.push(a.ref);
      }
      if (sameSpeaker) {
        a.speakerClash.push(b.ref);
        b.speakerClash.push(a.ref);
      }
      if (sameRoom || sameSpeaker) clashes += 1;
    }
  const days = [...new Set(moments.flatMap((m) => m.date ?? []))].sort().map((date): ProgrammeDay => {
    const own = moments.filter((m) => m.date === date);
    const placed = own.filter((m) => m.span);
    const names = [...new Set(placed.map((m) => m.room ?? NO_ROOM))].sort((a, b) => Number(a === NO_ROOM) - Number(b === NO_ROOM) || a.localeCompare(b, 'fr', { numeric: true }));
    // Une heure de fin où rien ne commence n'a pas de ligne à elle quand c'est la dernière.
    const starts = new Set(placed.map((m) => m.span!.start));
    const all = [...new Set(placed.flatMap((m) => [m.span!.start, ...(m.span!.end === null ? [] : [m.span!.end])]))].sort((a, b) => a - b);
    const times = all.filter((t, i) => i < all.length - 1 || starts.has(t));
    return { date, rooms: names, times, cells: names.flatMap((r) => cellsOf(r, placed.filter((m) => (m.room ?? NO_ROOM) === r), times)), untimed: own.filter((m) => !m.span) };
  });
  return { moments, days, undated: moments.filter((m) => !m.date), clashes };
}

/** Par jour, puis par heure ; sans heure puis sans date à la fin. */
export const inOrder = (o: ProgrammeOverview): Moment[] => [...o.moments].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || (a.span?.start ?? 9999) - (b.span?.start ?? 9999) || byRef(a, b));

export function clashText(m: Pick<Moment, 'roomClash' | 'speakerClash'>): string | null {
  const said = [m.roomClash.length > 0 && `même salle que ${m.roomClash.join(', ')}`, m.speakerClash.length > 0 && `même personne que ${m.speakerClash.join(', ')}`].filter(Boolean);
  return said.length > 0 ? `En même temps : ${said.join(' ; ')}` : null;
}
