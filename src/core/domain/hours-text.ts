/** Horaire écrit librement (« 14 h – 15 h 30 », « de 9h à 12h », « 14:00-15:30 ») lu en minutes depuis minuit (D-1110). Fonctions pures. */

import { isIsoDate } from './dates';

export interface HoursSpan {
  start: number;
  /** Peut dépasser minuit (« 22 h – 1 h » finit à 1 500) ; `null` : la fin n'est pas écrite, ou ne se lit pas. */
  end: number | null;
  /** Plusieurs plages écrites (« 9 h – 12 h, 14 h – 17 h ») : entre elles, la salle est libre. */
  slots?: { start: number; end: number }[];
}

const DAY = 24 * 60;
/** Une fin plus tôt que le début se lit le lendemain, jusqu'à cette durée ; au-delà, ce n'est pas une fin (« 14 h, durée 2 h »). */
const NIGHT_MAX = 10 * 60;
const TIME = /(?<!\d)([01]?\d|2[0-4])\s*(?:h(?:eures?)?(?![a-zà-ÿ])|:(?=\d))\s*([0-5]\d(?!\d|\s*h))?/gi;
/** « 9-12 h » et « de 9 à 12 h » : la première heure n'a pas son « h ». */
const BARE_START = /(?<![\d:h]|[h:]\s)\b([01]?\d|2[0-3])(\s*(?:-|–|—|à|\/)\s*(?:[01]?\d|2[0-4])\s*h)/gi;

/** « de 9 h 30 à 11 » : la dernière heure n'a pas son « h ». */
const BARE_END = /(h\s*(?:[0-5]\d)?\s*(?:-|–|—|à)\s*)([01]?\d|2[0-4])(?=\s*(?:$|[,;)/]))/gi;
/** Une durée n'est pas une heure ; « midi » et « minuit » en sont une, pas « après-midi ». */
const plain = (text: string) =>
  text
    .replace(/[(,;]?\s*\b(?:dur[ée]e|pendant)(?![a-zà-ÿ]).*$/i, '')
    .replace(/(?<![a-zà-ÿ-])midi\b/gi, '12 h')
    .replace(/(?<![a-zà-ÿ-])minuit\b/gi, '24 h')
    .replace(BARE_START, '$1 h$2')
    .replace(BARE_END, '$1$2 h');

/** `null` : aucune heure ne se lit. Plusieurs plages (« 9 h – 12 h, 14 h – 17 h ») : de la première heure à la dernière. */
export function readHours(text: unknown): HoursSpan | null {
  if (typeof text !== 'string') return null;
  const read = plain(text);
  const whole = spanOf(read);
  if (whole?.end == null) return whole;
  const slots = read.split(/[,;]|\s(?:et|puis)\s/i).flatMap(rangesOf);
  const apart = slots.length > 1 && slots.every((s, i) => i === 0 || s.start >= slots[i - 1]!.end);
  return apart ? { ...whole, slots } : whole;
}

/** Une barre sépare deux plages entières (« 9h-12h / 14h-17h ») ; entre deux heures seules (« 9h/12h »), elle dit « à » (D-1260). */
function rangesOf(part: string): { start: number; end: number }[] {
  const ranges = (texts: string[]) => texts.map(spanOf).flatMap((s) => (s?.end != null ? [{ start: s.start, end: s.end }] : []));
  const halves = part.split('/');
  const apart = ranges(halves);
  return apart.length > 1 && apart.length === halves.length ? apart : ranges([part]);
}

function spanOf(text: string): HoursSpan | null {
  const times = [...text.matchAll(TIME)].map((m) => Number(m[1]) * 60 + Number(m[2] ?? 0)).filter((t) => t <= DAY);
  const start = times[0];
  if (start === undefined || start === DAY) return null;
  const last = times.length > 1 ? times.at(-1)! : null;
  if (last === null || last === start) return { start, end: null };
  if (last > start) return { start, end: last };
  return { start, end: last + DAY - start <= NIGHT_MAX ? last + DAY : null };
}

/** « 14 h 30 », et « 1 h » pour 1 500 : l'heure du lendemain. */
export function hourText(minutes: number): string {
  const m = minutes % DAY;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`;
}

export const spanText = (s: HoursSpan): string => (s.end === null ? hourText(s.start) : `${hourText(s.start)} – ${hourText(s.end)}`);

/** Heure civile « HH:MM » d'un même jour ; `null` après minuit. */
export const clockOf = (minutes: number): string | null => (minutes < DAY ? `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}` : null);

/** Rendez-vous d'agenda : un seul jour, avec un début et une fin qui se lisent. */
export function eventOf(date: string | null, end: string | null, hours: string | null, place: string | null, timeZone: string): { start: string; end: string; timeZone: string; location: string } | null {
  const span = readHours(hours);
  const from = span && clockOf(span.start);
  const to = span?.end != null ? clockOf(span.end) : null;
  if (!isIsoDate(date) || end || !from || !to) return null;
  return { start: `${date}T${from}`, end: `${date}T${to}`, timeZone, location: (place ?? '').slice(0, 500) };
}
