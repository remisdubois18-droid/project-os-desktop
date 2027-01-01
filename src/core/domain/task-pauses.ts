/**
 * Tâche interrompue puis reprise (FN-11, D-1555 à D-1557 ; UC-16) : noyau pur, sans base, sans horloge.
 *
 * Un arrêt est une période sans travail au milieu d'une tâche : premier jour sans travail, dernier jour sans travail. Pour cette tâche seulement, ces jours
 * comptent comme des jours fermés (`withPauses`). Tous les calculs du planning lisent déjà les jours de travail de chaque tâche : la durée, le chemin
 * critique, le recalcul, les suivantes et la charge suivent donc l'arrêt sans règle nouvelle.
 *
 * - Un arrêt tient à ses dates : déplacer la tâche ne le déplace pas, la fin est recomptée.
 * - Poser, changer ou retirer un arrêt garde la quantité de travail : seule la fin bouge (`pausePlan`).
 * - Journées entières ; la reprise est toujours connue, elle se change quand on veut.
 */
import { dayNumber, formatDateFr, fromDayNumber, isIsoDate } from './dates';
import { countedHalves, halfCalendar, workDuration, type DayHalves } from './day-halves';
import { addWorkdays, countWorkdays, isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from './workdays';

export interface TaskPause {
  /** Premier jour sans travail (AAAA-MM-JJ), compris. */
  from: string;
  /** Dernier jour sans travail, compris. */
  to: string;
}
/** Arrêts d'une même tâche, au plus : leur liste tient dans un champ texte de Microsoft Project (255 signes). */
export const PAUSES_MAX = 10;

export const PAUSE_DATES_NEEDED = 'Indiquez le jour de l’arrêt et le jour de la reprise.';
export const PAUSE_ORDER = 'La reprise doit être après l’arrêt.';
export const PAUSE_BOUNDS = 'Une de ces dates n’existe pas, ou elle est hors de 2000 à 2999.';
export const PAUSE_TOO_MANY = `Une tâche s’arrête au plus ${PAUSES_MAX} fois.`;

const inBounds = (iso: unknown): iso is string => typeof iso === 'string' && isIsoDate(iso) && iso >= MIN_DATE && iso <= MAX_DATE;

/** Ce qui empêche d'enregistrer ces arrêts ; `null` : rien. */
export function checkPauses(pauses: readonly TaskPause[]): string | null {
  if (pauses.length > PAUSES_MAX) return PAUSE_TOO_MANY;
  if (pauses.some((p) => !inBounds(p.from) || !inBounds(p.to))) return PAUSE_BOUNDS;
  return pauses.some((p) => p.to < p.from) ? PAUSE_ORDER : null;
}

/** Dans l'ordre, ceux qui se touchent réunis. Suppose des arrêts valables. */
export function normalizePauses(pauses: readonly TaskPause[]): TaskPause[] {
  const out: TaskPause[] = [];
  for (const p of [...pauses].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))) {
    const last = out.at(-1);
    if (last && dayNumber(p.from) <= dayNumber(last.to) + 1) last.to = p.to > last.to ? p.to : last.to;
    else out.push({ from: p.from, to: p.to });
  }
  return out;
}

/** Arrêts enregistrés d'un élément ; une valeur illisible vaut aucun arrêt. */
export function readPauses(raw: string | null | undefined): TaskPause[] | undefined {
  if (!raw) return undefined;
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v) || !v.every((p): p is TaskPause => typeof p === 'object' && p !== null) || checkPauses(v) !== null) return undefined;
    return v.length > 0 ? normalizePauses(v) : undefined;
  } catch {
    return undefined;
  }
}
export const writtenPauses = (pauses: readonly TaskPause[] | undefined): string | null => (pauses?.length ? JSON.stringify(normalizePauses(pauses)) : null);
export const samePauses = (a: readonly TaskPause[] | undefined, b: readonly TaskPause[] | undefined): boolean => writtenPauses(a) === writtenPauses(b);

/** Changement d'arrêts à écrire avec des dates. */
export interface PausesChange {
  before: TaskPause[];
  after: TaskPause[];
}

const PAUSED = new WeakMap<WorkCalendar, Map<string, WorkCalendar>>();
/** Jours de travail d'une tâche arrêtée à ces dates. Même calendrier et mêmes arrêts : même objet, pour garder ses comptes. */
export function withPauses(cal: WorkCalendar, pauses: readonly TaskPause[] | undefined): WorkCalendar {
  const key = writtenPauses(pauses);
  const base = unpaused(cal);
  if (key === null) return base;
  let known = PAUSED.get(base);
  if (!known) PAUSED.set(base, (known = new Map()));
  let c = known.get(key);
  if (!c) {
    c = base.halfOf
      ? halfCalendar(withPauses(base.halfOf, pauses))
      : Object.freeze({ ...base, pausedOf: base, paused: Object.freeze(normalizePauses(pauses!).map((p) => Object.freeze({ from: dayNumber(p.from), to: dayNumber(p.to) }))) });
    known.set(key, c);
  }
  return c;
}
/** Le même calendrier, sans l'arrêt d'une tâche. */
export function unpaused(cal: WorkCalendar): WorkCalendar {
  if (cal.halfOf) return cal.halfOf.pausedOf ? halfCalendar(cal.halfOf.pausedOf) : cal;
  return cal.pausedOf ?? cal;
}

/** Arrêts de chaque élément qui compte par lui-même : ceux d'un parent, posés avant qu'il ait des sous-éléments, n'agissent plus. */
export function leafPauses(items: readonly { id: string; parentId?: string | null | undefined; deletedAt?: string | null; pauses?: TaskPause[] | undefined }[]): (id: string) => TaskPause[] | undefined {
  const paused = new Map(items.flatMap((i) => (i.pauses ? [[i.id, i.pauses] as const] : [])));
  if (paused.size > 0) for (const i of items) if (i.parentId && !i.deletedAt) paused.delete(i.parentId);
  return (id) => paused.get(id);
}

/** Arrêts dans un fichier d'échange : « 2027-01-05/2027-01-08;2027-02-01/2027-02-03 ». */
export const pausesCode = (pauses: readonly TaskPause[]): string => pauses.map((p) => `${p.from}/${p.to}`).join(';');
export function pausesFromCode(text: string): TaskPause[] | undefined {
  if (text === '') return undefined;
  const pauses = text.split(';').map((x): TaskPause => {
    const [from = '', to = ''] = x.split('/');
    return { from, to };
  });
  return checkPauses(pauses) === null ? normalizePauses(pauses) : undefined;
}

/** Arrêts qui coupent vraiment cette période : du travail avant, du travail après. */
export const pausesIn = (span: { start: string; end: string }, pauses: readonly TaskPause[] | undefined): TaskPause[] => (pauses ?? []).filter((p) => p.from > span.start && p.to < span.end);

/** La même liste vide pour tous : une ligne sans arrêt n'est pas redessinée. */
const NONE: TaskPause[] = [];
/**
 * Arrêts à montrer sur la barre d'un élément (D-1558) : règle unique de tous les écrans et du PDF. Ceux d'un parent ne se montrent pas, comme ils ne
 * comptent pas. `items` : tous les éléments des types du Planning, filtrés ou non, comme
 * l'arbre du Gantt.
 */
export function shownPauses(items: Parameters<typeof leafPauses>[0]): (id: string, span: { start: string; end: string }) => TaskPause[] {
  const leaf = leafPauses(items);
  return (id, span) => {
    const pauses = leaf(id);
    return pauses ? pausesIn(span, pauses) : NONE;
  };
}
export const pausedOn = (iso: string, pauses: readonly TaskPause[] | undefined): boolean => !!pauses?.some((p) => p.from <= iso && iso <= p.to);

export interface BarCut {
  /** Trous de la barre, en jours comptés depuis son bord gauche. */
  holes: { from: number; days: number; text: string }[];
  /** Plus longue partie travaillée, la première à longueur égale : la place du titre. */
  room: { from: number; days: number };
}
/** Trous d'une barre dessinée de `start` à `end`, qui peut ne montrer qu'un morceau de la tâche ; `null` : barre pleine. */
export function cutBar({ start, end }: { start: string; end: string }, pauses: readonly TaskPause[] | undefined): BarCut | null {
  const day = (iso: string): number => dayNumber(iso) - dayNumber(start);
  const holes = (pauses ?? [])
    .filter((p) => p.to >= start && p.from <= end)
    .map((p) => {
      const from = Math.max(0, day(p.from));
      return { from, days: Math.min(day(end), day(p.to)) + 1 - from, text: `Tâche ${pauseText(p)}` };
    });
  if (holes.length === 0) return null;
  const room = [0, ...holes.map((h) => h.from + h.days)].map((from, i) => ({ from, days: (holes[i]?.from ?? day(end) + 1) - from })).reduce((a, b) => (b.days > a.days ? b : a));
  return { holes, room };
}

const resumeOf = (p: TaskPause): string => fromDayNumber(dayNumber(p.to) + 1);
/** « interrompue du 05/01/2027 au 08/01/2027 » : premier et dernier jours sans travail. */
export const pauseText = (p: TaskPause): string => (p.from === p.to ? `interrompue le ${formatDateFr(p.from)}` : `interrompue du ${formatDateFr(p.from)} au ${formatDateFr(p.to)}`);
export const pausesText = (pauses: readonly TaskPause[]): string => pauses.map(pauseText).join(', ');

/** Arrêt saisi : le jour où le travail s'arrête, le jour où il reprend. */
export function pauseFrom(stop: string, resume: string): { ok: true; pause: TaskPause } | { ok: false; message: string } {
  if (!stop || !resume) return { ok: false, message: PAUSE_DATES_NEEDED };
  if (!inBounds(stop) || !inBounds(resume)) return { ok: false, message: PAUSE_BOUNDS };
  if (resume <= stop) return { ok: false, message: PAUSE_ORDER };
  return { ok: true, pause: { from: stop, to: fromDayNumber(dayNumber(resume) - 1) } };
}
/** Jour de reprise d'un arrêt, tel qu'il se saisit. */
export const resumeDay = (p: TaskPause): string => (p.to >= MAX_DATE ? p.to : resumeOf(p));

export type PausePlan = { ok: true; end: string; halves: DayHalves; pauses: TaskPause[] } | { ok: false; message: string };
/**
 * Fin de la tâche si ses arrêts deviennent `after` : même début, même quantité de travail. `cal` : jours de travail de la personne, avec ou sans les arrêts
 * actuels. `added` : l'arrêt qu'on pose, qui doit tomber pendant la tâche, après au moins un jour de travail.
 */
export function pausePlan(cal: WorkCalendar, t: { start: string; end: string; halves?: DayHalves | undefined }, before: readonly TaskPause[] | undefined, after: readonly TaskPause[], added?: TaskPause): PausePlan {
  const refused = checkPauses(after);
  if (refused !== null) return { ok: false, message: refused };
  const [was, now] = [withPauses(cal, before), withPauses(cal, after)];
  const pauses = normalizePauses(after);
  if (added) {
    if (added.from <= t.start) return { ok: false, message: `L’arrêt doit venir après le début de la tâche, le ${formatDateFr(t.start)}. Pour commencer plus tard, déplacez la tâche.` };
    const others = withPauses(cal, after.filter((p) => p !== added));
    const alone = endOf(others, t, was);
    if (alone !== null && added.from > alone.end) return { ok: false, message: `L’arrêt doit commencer avant la fin de la tâche, le ${formatDateFr(alone.end)}.` };
    if (countWorkdays(others, added.from, added.to) === 0) return { ok: false, message: 'Aucun jour de travail dans cette période : l’interruption ne changerait rien.' };
    if (countWorkdays(others, t.start, fromDayNumber(dayNumber(added.from) - 1)) === 0) return { ok: false, message: 'Aucun jour de travail avant l’arrêt : déplacez plutôt le début de la tâche.' };
  }
  const end = endOf(now, t, was);
  return end === null ? { ok: false, message: PAUSE_BOUNDS } : { ok: true, ...end, pauses };
}

/** Le `n`-ième jour de travail après `iso` ; `null` après 2999. */
function ahead(cal: WorkCalendar, iso: string, n: number): string | null {
  try {
    return addWorkdays(cal, iso, n);
  } catch {
    return null;
  }
}

/** Fin de la même quantité de travail (comptée sur `was`) comptée sur `now`, avec ses demi-journées. */
function endOf(now: WorkCalendar, t: { start: string; end: string; halves?: DayHalves | undefined }, was: WorkCalendar): { end: string; halves: DayHalves } | null {
  const h = countedHalves(was, { ...t });
  const halves = { start: !!t.halves?.start, end: h.end };
  const days = Math.max(1, countWorkdays(was, t.start, t.end));
  const first = isWorkday(now, t.start) ? t.start : ahead(now, t.start, 1);
  const end = first === null ? null : ahead(now, first, days - 1);
  return end === null || !(workDuration(now, { start: t.start, end, halves }) > 0) ? null : { end, halves };
}
