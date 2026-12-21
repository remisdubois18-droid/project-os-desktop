/**
 * Réunions récurrentes et agendas (chantier R2 de l'audit du 18/12/2026, D-480) : passage entre le rythme d'une série
 * (`MeetingRhythm`, `recurrence.ts`) et la règle de répétition d'un agenda iCalendar (RRULE, RFC 5545 §3.3.10), dans les deux sens.
 *
 * - **Écriture** (`seriesRule`) : une règle exacte pour chacun des quatre rythmes. « Chaque mois, le 31 » (dernier jour du mois)
 *   s'écrit `BYMONTHDAY=-1` ; « le 29 » ou « le 30 » (ou le dernier jour d'un mois plus court) s'écrivent
 *   `BYMONTHDAY=28,29(,30);BYSETPOS=-1`, ce qui donne exactement les mêmes dates que le calcul des séances.
 * - **Lecture** (`readRule`) : une règle n'est acceptée que si elle donne **exactement** les dates d'un des quatre rythmes, à partir
 *   de la date de début de l'événement. Sinon, elle est refusée avec une phrase en français simple, jamais ignorée en silence.
 *   La fin (`COUNT`, `UNTIL`) est rendue telle quelle : sa conversion en dernière date dépend du fuseau, faite par l'appelant.
 */
import { type MeetingRhythm, weekdayIndex, weekdayRank } from './recurrence';

const DAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;

/** Règle de répétition d'une série (sans fin : l'appelant ajoute `UNTIL` s'il y en a une). */
export function seriesRule(rhythm: MeetingRhythm, anchor: string): string {
  const day = DAY_CODES[weekdayIndex(anchor)]!;
  if (rhythm === 'weekly') return `FREQ=WEEKLY;BYDAY=${day}`;
  if (rhythm === 'biweekly') return `FREQ=WEEKLY;INTERVAL=2;BYDAY=${day}`;
  if (rhythm === 'monthly_weekday') return `FREQ=MONTHLY;BYDAY=${weekdayRank(anchor)}${day}`;
  const d = Number(anchor.slice(8, 10));
  if (d <= 28) return `FREQ=MONTHLY;BYMONTHDAY=${d}`;
  if (d === 31) return 'FREQ=MONTHLY;BYMONTHDAY=-1';
  return `FREQ=MONTHLY;BYMONTHDAY=${d === 29 ? '28,29' : '28,29,30'};BYSETPOS=-1`;
}

/** Valeur `UNTIL` lue : jour, heure éventuelle, écrite en UTC (`Z`) ou non. */
export interface RuleUntil {
  date: string;
  time: string | null;
  utc: boolean;
}

export type RuleRead = { ok: true; rhythm: MeetingRhythm; count?: number; until?: RuleUntil } | { ok: false; reason: string };

const NO = (reason: string): RuleRead => ({ ok: false, reason });
const KNOWN_PARTS = new Set(['FREQ', 'INTERVAL', 'BYDAY', 'BYMONTHDAY', 'BYSETPOS', 'COUNT', 'UNTIL', 'WKST']);
const FREQ_WORDS: Record<string, string> = { SECONDLY: 'chaque seconde', MINUTELY: 'chaque minute', HOURLY: 'chaque heure', DAILY: 'chaque jour', YEARLY: 'chaque année' };
const PART_WORDS: Record<string, string> = {
  BYMONTH: 'certains mois seulement',
  BYWEEKNO: 'certaines semaines de l’année seulement',
  BYYEARDAY: 'certains jours de l’année seulement',
  BYHOUR: 'plusieurs heures dans la journée',
  BYMINUTE: 'plusieurs heures dans la journée',
  BYSECOND: 'plusieurs heures dans la journée',
};

/**
 * Lecture d'une règle RRULE, rapportée à la date de début `first` (AAAA-MM-JJ, dans le repère de la règle). Acceptée seulement si
 * elle donne exactement les séances d'un des quatre rythmes ; sinon refus avec la raison dite simplement.
 */
export function readRule(rule: string, first: string): RuleRead {
  const parts = new Map<string, string>();
  for (const piece of rule.trim().split(';')) {
    if (!piece) continue;
    const eq = piece.indexOf('=');
    if (eq < 1) return NO('règle illisible');
    const key = piece.slice(0, eq).toUpperCase();
    if (parts.has(key)) return NO('règle illisible');
    parts.set(key, piece.slice(eq + 1).toUpperCase());
  }
  for (const key of parts.keys()) {
    if (!KNOWN_PARTS.has(key)) return NO(PART_WORDS[key] ?? 'règle trop complexe');
  }
  const freq = parts.get('FREQ');
  if (!freq) return NO('règle illisible');
  if (freq !== 'WEEKLY' && freq !== 'MONTHLY') return NO(FREQ_WORDS[freq] ?? 'règle illisible');
  const intervalText = parts.get('INTERVAL') ?? '1';
  if (!/^\d{1,4}$/.test(intervalText) || Number(intervalText) < 1) return NO('règle illisible');
  const interval = Number(intervalText);
  const end = readEnd(parts);
  if ('reason' in end) return NO(end.reason);
  const day = DAY_CODES[weekdayIndex(first)]!;
  const byDay = parts.get('BYDAY')?.split(',');
  const byMonthDay = parts.get('BYMONTHDAY')?.split(',');
  const bySetPos = parts.get('BYSETPOS');
  const done = (rhythm: MeetingRhythm): RuleRead => ({ ok: true, rhythm, ...end });

  if (freq === 'WEEKLY') {
    if (interval > 2) return NO(`toutes les ${interval} semaines`);
    if (byMonthDay || bySetPos) return NO('règle trop complexe');
    if (byDay && byDay.length > 1) return NO('plusieurs jours par semaine');
    if (byDay && byDay[0] !== day) return NO('un autre jour de la semaine que celui de la première séance');
    return done(interval === 1 ? 'weekly' : 'biweekly');
  }
  if (interval > 1) return NO(`tous les ${interval} mois`);
  const d = Number(first.slice(8, 10));
  if (byDay) {
    if (byMonthDay || byDay.length > 1) return NO('plusieurs jours par mois');
    const m = /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/.exec(byDay[0]!);
    if (!m) return NO('règle illisible');
    if (m[2] !== day) return NO('un autre jour de la semaine que celui de la première séance');
    if (m[1] !== undefined && bySetPos !== undefined) return NO('règle trop complexe');
    const rankText = m[1] ?? bySetPos;
    if (rankText === undefined) return NO('chaque semaine du mois');
    const rank = Number(rankText);
    if (rank === -1 || (rank >= 1 && rank <= 4)) {
      if (rank !== weekdayRank(first)) {
        if (rank === -1) return NO('le dernier jour de ce nom du mois, mais la première séance ne l’est pas');
        return NO(weekdayRank(first) === -1 ? `le ${rank === 1 ? '1er' : `${rank}e`} jour de ce nom du mois, alors que la première séance est aussi le dernier : Project OS les confondrait` : `le ${rank === 1 ? '1er' : `${rank}e`} jour de ce nom du mois, qui n’est pas celui de la première séance`);
      }
      return done('monthly_weekday');
    }
    return NO(rank === 5 ? 'le 5e jour de ce nom du mois, qui n’existe pas tous les mois' : 'règle trop complexe');
  }
  if (!byMonthDay) {
    if (bySetPos) return NO('règle trop complexe');
    return d <= 28 ? done('monthly_day') : NO(`le ${d} de chaque mois, en sautant les mois plus courts`);
  }
  const days = byMonthDay.map(Number);
  if (days.some((x) => !Number.isInteger(x))) return NO('règle illisible');
  if (days.length === 1 && !bySetPos) {
    if (days[0] === d && d <= 28) return done('monthly_day');
    if (days[0] === -1 && d === 31) return done('monthly_day');
    if (days[0] === d) return NO(`le ${d} de chaque mois, en sautant les mois plus courts`);
    if (days[0] === -1) return NO('le dernier jour de chaque mois, que Project OS ne garde que pour une première séance un 31');
    return NO('un autre jour du mois que celui de la première séance');
  }
  // « Le 29 ou le 30, ou le dernier jour d'un mois plus court » (forme écrite par `seriesRule`).
  const expected = d === 29 ? '28,29' : d === 30 ? '28,29,30' : d === 31 ? '28,29,30,31' : null;
  if (bySetPos === '-1' && expected && [...days].sort((a, b) => a - b).join(',') === expected) return done('monthly_day');
  return NO(days.length > 1 ? 'plusieurs jours par mois' : 'règle trop complexe');
}

function readEnd(parts: Map<string, string>): { count?: number; until?: RuleUntil } | { reason: string } {
  const count = parts.get('COUNT');
  const until = parts.get('UNTIL');
  if (count !== undefined && until !== undefined) return { reason: 'règle illisible' };
  if (count !== undefined) {
    if (!/^\d{1,6}$/.test(count) || Number(count) < 1) return { reason: 'règle illisible' };
    return { count: Number(count) };
  }
  if (until !== undefined) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(until);
    if (!m) return { reason: 'date de fin de la répétition illisible' };
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    const check = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== date) return { reason: 'date de fin de la répétition illisible' };
    return { until: { date, time: m[4] === undefined ? null : `${m[4]}:${m[5]}:${m[6]}`, utc: m[7] === 'Z' } };
  }
  return {};
}
