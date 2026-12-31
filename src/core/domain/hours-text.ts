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
/** « entre 12 h et 14 h » : une seule plage. */
const BETWEEN = /(?<![a-zà-ÿ])entre\s+(\d{1,2}(?:\s*h(?:eures?)?(?:\s*[0-5]\d(?!\d))?|:[0-5]\d)?)\s+et\s+(?=\d)/gi;
/** « (2h) », « (soit 2 h 30) », « (1h environ) » : une durée, si une plage entière est déjà écrite devant et qu'aucune heure n'y est plus petite. */
const DURATION = /^\s*(?:(?:soit|environ|env\.?|~|≈)\s*)?\d+(?:[.,]\d+)?\s*(?:h(?:eures?)?|min(?:utes?)?)\s*(?:\d{1,2}\s*(?:min(?:utes?)?)?)?\s*(?:environ|env\.?|max\.?)?\s*$/i;
const RANGE_BEFORE = /(?:\d|midi|minuit)\s*(?:h(?:eures?)?\s*\d{0,2}|:\d\d)?\s*(?:-|–|—|à|\/)\s*(?:\d|midi|minuit)/i;
function isDuration(inner: string, before: string): boolean {
  if (!DURATION.test(inner) || !RANGE_BEFORE.test(before)) return false;
  if (!/\d\s*h/i.test(inner)) return true;
  // « 9h-12h (13h30) » continue la journée : c'est une heure.
  const hours = [...before.replace(/(h(?:eures?)?\s*|:)\d\d/gi, '$1').replace(/midi/gi, '12 h').replace(/minuit/gi, '24 h').matchAll(/\d+/g)].map(Number);
  return Number(/\d+/.exec(inner)![0]) <= Math.max(...hours);
}
/** Une durée n'est pas une heure ; « midi » et « minuit » en sont une, même après le tiret d'une plage (« 9h-midi »), pas « après-midi » ni « pause-midi ». */
const plain = (text: string) =>
  text
    .replace(/[(,;]?\s*\b(?:dur[ée]e|pendant)(?![a-zà-ÿ]).*$/i, '')
    .replace(/\(([^()]*)\)/g, (said, inner: string, at: number, all: string) => (isDuration(inner, all.slice(0, at)) ? ' ' : said))
    .replace(/(?:(?<![a-zà-ÿ‐‑-]|apr[èe]s\s+)|(?<=\d\s*(?:h(?:eures?)?)?\s*[‐‑-]))(midi|minuit)\b/gi, (word) => (word.toLowerCase() === 'midi' ? '12 h' : '24 h'))
    .replace(BETWEEN, '$1 - ')
    .replace(BARE_START, '$1 h$2')
    .replace(BARE_END, '$1$2 h');

const HOUR = String.raw`\d{1,2}\s*(?:h(?:eures?)?(?![a-zà-ÿ])|:)\s*(?:[0-5]\d(?!\d|\s*h))?`;
const BREAK_WORD = String.raw`(?<![a-zà-ÿ-])(?:pauses?|coupures?|interruptions?|d[ée]jeuners?|repas)(?![a-zà-ÿ])`;
const HAS_BREAK = new RegExp(BREAK_WORD, 'i');
/** « dont 1 h de pause » : une durée, pas une heure. */
const BREAK_LENGTH = new RegExp(String.raw`${HOUR}\s*de\s+${BREAK_WORD}`, 'gi');
/** Une heure seule jusque-là, après « pause », est une durée (« pause 1 h ») ; au-delà, un moment (« déjeuner 12 h 30 »). */
const LENGTH_MAX = 3 * 60;
/** « pause 12 h - 14 h », « déjeuner de 12 h à 13 h », « pause déjeuner à 12 h 30 ». */
const RANGE = String.raw`${HOUR}(?:\s*(?:-|–|—|\/|(?:jusqu['’])?à)\s*${HOUR})?`;
const BREAK = new RegExp(String.raw`${BREAK_WORD}[^\d,;()/]*(${RANGE})?`, 'gi');
/** « pauses 12 h - 13 h, 15 h - 15 h 15 ». */
const BREAKS = new RegExp(String.raw`${BREAK_WORD}[^\d,;()/]*(${RANGE}(?:\s*(?:,|;|et)\s*${RANGE})*)?`, 'gi');
const partsOf = (text: string): string[] => text.split(/[,;]|\s(?:et|puis)\s/i);
/** Entre parenthèses, une pause se dit par son mot, ou par des heures sans rien d'autre ; « atelier 14 h - 16 h » fait partie de la journée. */
const isBreak = (part: string): boolean => HAS_BREAK.test(part) || !/[a-zà-ÿ]/i.test(part.replace(TIME, ' ').replace(/(?<![a-zà-ÿ])(?:de|à|et|libre)(?![a-zà-ÿ])/gi, ' '));

/**
 * Horaire écrit avec sa pause (D-1495) : l'horaire est celui du reste du texte. `null` : ces heures ne sont pas dans l'horaire, il se lit en entier.
 * `breaks` : une pause, ou plusieurs à la suite.
 */
function aroundBreaks(text: string, breaks: RegExp): HoursSpan | null {
  const holes: { start: number; end: number }[] = [];
  const asides: { start: number; end: number }[] = [];
  const keep = (part: string, to: typeof holes, alone: boolean): void => {
    const span = spanOf(part);
    if (span?.end != null) to.push({ start: span.start, end: span.end });
    else if (span && alone && span.start > LENGTH_MAX) asides.push({ start: span.start, end: span.start });
  };
  const rest = text
    .replace(BREAK_LENGTH, ' ')
    .replace(/\(([^()]*)\)/g, (_all, inside: string) => {
      for (const part of partsOf(inside)) keep(part, isBreak(part) ? holes : asides, false);
      return ' ';
    })
    .replace(breaks, (_all, hours?: string) => {
      for (const part of partsOf(hours ?? '')) keep(part, holes, true);
      return ' ';
    });
  const whole = rest === text ? null : spanOf(rest);
  if (whole?.end == null) return null;
  const end = whole.end;
  const during = (r: { start: number; end: number }, shift: number) => r.start + shift >= whole.start && r.end + shift <= end;
  if (![...holes, ...asides].every((r) => during(r, 0) || during(r, DAY))) return null;
  // La salle et les personnes sont libres pendant la pause ; après minuit, seuls le début et la fin comptent.
  const free = holes.filter((r) => during(r, 0)).sort((a, b) => a.start - b.start);
  const slots = slotsOf(rest) ?? [{ start: whole.start, end }];
  const cut = free.reduce((all, r) => all.flatMap((s) => (r.start >= s.end || r.end <= s.start ? [s] : [{ start: s.start, end: r.start }, { start: r.end, end: s.end }].filter((x) => x.end > x.start))), slots);
  return cut.length > 1 ? { ...whole, slots: cut } : whole;
}

/** Plages écrites l'une après l'autre ; `null` : une seule. */
function slotsOf(text: string): { start: number; end: number }[] | null {
  const slots = partsOf(text).flatMap(rangesOf);
  return slots.length > 1 && slots.every((s, i) => i === 0 || s.start >= slots[i - 1]!.end) ? slots : null;
}

/** `null` : aucune heure ne se lit. Plusieurs plages (« 9 h – 12 h, 14 h – 17 h ») : de la première heure à la dernière. */
export function readHours(text: unknown): HoursSpan | null {
  if (typeof text !== 'string') return null;
  const read = plain(text);
  const around = aroundBreaks(read, BREAKS) ?? aroundBreaks(read, BREAK);
  if (around) return around;
  const whole = spanOf(read);
  if (whole?.end == null) return whole;
  const slots = slotsOf(read);
  return slots ? { ...whole, slots } : whole;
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
