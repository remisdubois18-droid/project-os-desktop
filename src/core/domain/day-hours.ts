/**
 * Affichage « Heures » de « Ma journée » (D-1391, UC-16) : où se pose chaque ligne, ce qui se chevauche, les heures montrées. Fonctions pures, en
 * minutes depuis minuit à l'horloge du poste : le jour d'un changement d'heure, la grille garde ses vingt-quatre heures.
 */
export const DAY_END = 24 * 60;
/** Une ligne se pose au quart d'heure. */
export const SNAP = 15;
/** Place montrée d'une ligne sans durée prévue ; elle n'est ni enregistrée ni comptée. */
export const NOMINAL = 30;
/** Pause du midi ajoutée à la durée d'une journée, tant que la personne n'a pas écrit ses heures. */
const BREAK = 60;
const OPENS = 9 * 60;
const NOON = 12 * 60;
/** Pause gardée libre par « Placer mes tâches », au plus : au-delà, ce sont des heures ouvertes que la personne a écrites larges. */
const BREAK_MAX = 120;

/** Minute de la journée, à lire : « 14 h 05 ». */
export const hourText = (minute: number): string => `${String(Math.floor(minute / 60)).padStart(2, '0')} h ${String(minute % 60).padStart(2, '0')}`;
/** « 14 h 00 – 15 h 30 », ou « 14 h 00 » sans durée prévue. */
export const spanText = (start: string, minutes: number | null): string => (minutes === null ? hourText(minuteOf(start)) : `${hourText(minuteOf(start))} – ${hourText(endOf(minuteOf(start), minutes))}`);

/** « 14:05 » en minutes ; « 24:00 » est la fin du jour. */
export const minuteOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Heures de travail : écrites par la personne, sinon à partir de 9 h, la durée de sa journée et une heure de pause. */
export const workHours = (hours: { from: string; to: string } | undefined, minutes: number): { from: number; to: number } =>
  hours ? { from: minuteOf(hours.from), to: minuteOf(hours.to) } : { from: Math.min(OPENS, Math.max(0, DAY_END - minutes)), to: Math.min(DAY_END, OPENS + minutes + BREAK) };

export interface Span {
  from: number;
  to: number;
}
export interface Placed extends Span {
  id: string;
}

/** Fin d'une ligne : sa durée prévue, sinon une demi-heure montrée ; jamais au-delà de minuit. */
export const endOf = (from: number, minutes: number | null): number => Math.min(DAY_END, from + (minutes ?? NOMINAL));

/** Début posé au quart d'heure, la ligne tenant dans le jour. */
export const snapped = (from: number, length: number): number => Math.max(0, Math.min(Math.floor((DAY_END - Math.min(length, DAY_END)) / SNAP) * SNAP, Math.round(from / SNAP) * SNAP));

/** Un cran plus tôt ou plus tard : 9 h 10 va à 9 h 15, puis à 9 h 30. */
export const stepped = (at: number, dir: -1 | 1): number => (dir > 0 ? Math.floor(at / SNAP) * SNAP + SNAP : Math.ceil(at / SNAP) * SNAP - SNAP);

/** Au bout de sa course, un cran ne ramène pas en arrière : la ligne reste où elle est. */
const onward = (was: number, to: number, dir: -1 | 1): number => (dir > 0 ? Math.max(was, to) : Math.min(was, to));

/** Début après un cran, la ligne tenant dans le jour. */
export const moved = (from: number, length: number, dir: -1 | 1): number => onward(from, snapped(stepped(from, dir), length), dir);

/** Durée après un cran ; au moins un quart d'heure, sans dépasser minuit. */
export const stretched = (from: number, length: number, dir: -1 | 1): number => onward(length, Math.max(SNAP, Math.min(DAY_END - from, stepped(length, dir))), dir);

/** Colonnes côte à côte des lignes qui se touchent : `lane` sur `lanes`. Une ligne très courte occupe au moins un quart d'heure à l'écran. */
export function lanesOf(blocks: readonly Placed[]): Map<string, { lane: number; lanes: number }> {
  const sorted = [...blocks].sort((a, b) => a.from - b.from || b.to - a.to || a.id.localeCompare(b.id));
  const seen = (b: Span) => Math.max(b.to, b.from + SNAP);
  const out = new Map<string, { lane: number; lanes: number }>();
  let group: { id: string; lane: number }[] = [];
  let ends: number[] = [];
  const close = () => {
    for (const g of group) out.set(g.id, { lane: g.lane, lanes: ends.length });
    group = [];
    ends = [];
  };
  for (const b of sorted) {
    if (ends.length > 0 && ends.every((end) => end <= b.from)) close();
    const free = ends.findIndex((end) => end <= b.from);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = seen(b);
    group.push({ id: b.id, lane });
  }
  close();
  return out;
}

/** Lignes qui se chevauchent, deux par deux, dans l'ordre des heures ; bout à bout, elles ne se chevauchent pas. */
export function overlapsOf<T extends Placed>(blocks: readonly T[]): { a: T; b: T; from: number }[] {
  const sorted = [...blocks].sort((x, y) => x.from - y.from || x.to - y.to || x.id.localeCompare(y.id));
  return sorted.flatMap((a, i) => sorted.slice(i + 1).flatMap((b) => (b.from < a.to ? [{ a, b, from: b.from }] : [])));
}

/** Heures montrées, en heures entières : la journée de travail et une heure autour, élargies à tout ce qui est posé. */
export function shownHours(work: Span, blocks: readonly Span[]): Span {
  const from = Math.min(work.from - 60, ...blocks.map((b) => b.from));
  const to = Math.max(work.to + 60, ...blocks.map((b) => Math.max(b.to, b.from + SNAP)));
  return { from: Math.max(0, Math.floor(from / 60) * 60), to: Math.min(DAY_END, Math.ceil(to / 60) * 60) };
}

/**
 * Heures où « Placer mes tâches » peut poser (D-1565) : de maintenant à la fin de la journée de travail, sans la demi-journée non travaillée, et sans la
 * pause de midi, que l'on déduit de l'écart entre les heures et la durée de la journée.
 */
export function openHours(work: Span, minutes: number, off: 'day' | 'am' | 'pm' | null, now: number): Span[] {
  const from = Math.max(now, off === 'am' ? Math.max(work.from, NOON) : work.from);
  const to = off === 'pm' ? Math.min(work.to, NOON) : work.to;
  const pause = off === 'am' || off === 'pm' ? 0 : Math.min(BREAK_MAX, work.to - work.from - minutes);
  const parts = pause > 0 && work.from < NOON && NOON + pause < work.to ? [{ from, to: Math.min(to, NOON) }, { from: Math.max(from, NOON + pause), to }] : [{ from, to }];
  return parts.filter((p) => p.to > p.from);
}

/**
 * Pose chaque tâche, dans l'ordre donné, au premier quart d'heure où elle tient en entier. Rien de ce qui est déjà posé (`taken`) ne bouge, et une tâche
 * n'est jamais coupée en deux. Une tâche absente du résultat ne tient pas.
 */
export function placeAll(tasks: readonly { id: string; minutes: number | null }[], taken: readonly Span[], open: readonly Span[]): Map<string, number> {
  const busy: Span[] = [...taken];
  const out = new Map<string, number>();
  for (const { id, minutes } of tasks) {
    const length = minutes ?? NOMINAL;
    for (const part of open) {
      let at = Math.ceil(part.from / SNAP) * SNAP;
      for (let hit; (hit = busy.find((b) => b.from < at + length && b.to > at)); ) at = Math.ceil(hit.to / SNAP) * SNAP;
      if (at + length > part.to) continue;
      busy.push({ from: at, to: at + length });
      out.set(id, at);
      break;
    }
  }
  return out;
}
