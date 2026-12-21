/**
 * Invitation récurrente (chantier R2 de l'audit du 18/12/2026, D-480) : une invitation `.ics` qui se répète devient une série de
 * réunions (mêmes règles que R1 : rythme, fin, exceptions d'une séance), au lieu de ne garder que sa première date.
 *
 * - **Rythme** : la règle de répétition doit donner exactement l'un des quatre rythmes (`readRule`) ; sinon l'invitation est
 *   refusée avec une phrase claire, jamais ramenée en silence à une seule date.
 * - **Fin** : `COUNT` donne un nombre de séances, `UNTIL` une dernière date (comparée à l'heure de début, dans le fuseau de
 *   l'invitation) ; sans fin, la série est sans fin. Plus de `SERIES_MAX_SESSIONS` séances : refus.
 * - **Exceptions** : une date retirée (`EXDATE`) ou une séance annulée n'est pas créée ; une séance déplacée à un autre jour est
 *   créée à ce jour. Un autre titre d'une seule séance est dit, à reporter à la main.
 * - **Heures** (R3, D-481) : l'heure de début et de fin de l'invitation remplit les champs d'heure de la série, avec son fuseau
 *   (`TZID` connu du poste ; heure flottante ou fuseau inconnu : fuseau du poste, et c'est dit pour un fuseau inconnu). Une séance
 *   modifiée seule à d'autres heures garde les siennes. Une invitation écrite en heure universelle prend l'heure du poste, sauf si
 *   cette heure change avec l'heure d'été d'une séance à l'autre : elle reste alors en heure universelle (exacte), et c'est dit.
 *   Une invitation sans heure reste une série « journée entière ».
 * - **Fuseaux** : les dates sont celles écrites dans l'invitation. Une invitation écrite en UTC est ramenée au jour du poste ; si
 *   ce jour change d'une séance à l'autre (heure d'été près de minuit), elle est refusée plutôt que décalée en silence.
 */
import { type IcsDateValue, isKnownTimeZone, type ParsedEvent, zoneOffsetMinutes } from '../connectors/ics';
import type { MeetingHours } from '../contracts/api/meetings';
import { formatDateFr } from '../domain/dates';
import { type MeetingRhythm, SERIES_MAX_SESSIONS, sessionDate } from './recurrence';
import { readRule } from './recurrence-ics';

/**
 * R3 (D-481) : heures d'une invitation qui se répète. `start`, `end`, `timeZone` : heures de la série (`end` `null` : fin absente de
 * l'invitation, à saisir) ; `sessions` : séances prévues (date prévue) à d'autres heures (`null` : journée entière).
 */
export interface InvitationHours {
  start: string;
  end: string | null;
  timeZone: string;
  sessions: { date: string; hours: MeetingHours | null }[];
}

/** Série lue d'une invitation : rythme, fin, séances retirées et déplacées (dates prévues, jour du poste), heures (R3). */
export interface InvitationRepeat {
  rhythm: MeetingRhythm;
  end: { kind: 'count'; count: number } | { kind: 'until'; until: string } | { kind: 'endless' };
  skip: string[];
  moves: { date: string; to: string }[];
  /** R3 (D-481) : heures de la série ; `null` : journée entière, ou heures que l'outil ne sait pas reprendre (dit dans `problems`). */
  hours?: InvitationHours | null;
}

export const INVITATION_SERIES_TEXTS = {
  oneOfSeries: 'Invitation d’une seule séance d’une série : elle est reprise comme une réunion seule.',
  oneSession: 'La répétition de l’invitation ne compte qu’une séance : elle est reprise comme une réunion seule.',
  refused: (reason: string) => `Cette invitation se répète d’une façon que Project OS ne sait pas reprendre (${reason}) : rien n’est repris. Planifiez la série à la main.`,
  tooMany: (n: number | null) => `Cette invitation compte ${n === null ? `plus de ${SERIES_MAX_SESSIONS}` : n} séances : Project OS en planifie au plus ${SERIES_MAX_SESSIONS} d’un coup. Rien n’est repris ; planifiez une série plus courte ou sans fin.`,
  dayShift: 'Cette invitation est écrite en heure universelle et le jour de ses séances change avec l’heure d’été sur ce poste : rien n’est repris. Planifiez la série à la main.',
  unknownException: (date: string) => `Une exception de l’invitation (le ${formatDateFr(date)}) ne tombe sur aucune séance de la série : elle est ignorée.`,
  unreadableException: 'Une séance modifiée de l’invitation n’a pas de date lisible : elle est ignorée.',
  otherTime: (date: string, time: string) => `La séance du ${formatDateFr(date)} est à ${time} dans l’invitation : reportez cette heure sur la séance.`,
  hoursOtherDay: 'La réunion de l’invitation finit un autre jour que son début : ses heures ne sont pas reprises. Saisissez-les.',
  hoursNoEnd: 'L’invitation ne donne pas d’heure de fin : saisissez-la.',
  hoursUnknownZone: (zone: string) => `Le fuseau « ${zone} » de l’invitation n’est pas connu de ce poste : ses heures sont reprises telles qu’écrites, à l’heure de ce poste. Vérifiez-les.`,
  hoursUtcOtherDay: 'L’invitation est écrite en heure universelle, un autre jour qu’à l’heure de ce poste, et cette heure change avec l’heure d’été : ses heures ne sont pas reprises. Saisissez-les.',
  hoursUtc: (start: string) =>
    `L’invitation est écrite en heure universelle et l’heure de ce poste change avec l’heure d’été : les séances restent à ${start.replace(':', ' h ')} en heure universelle (fuseau UTC), l’heure exacte de chaque séance.`,
  unknownZone: (zone: string) => `Le fuseau « ${zone} » de l’invitation n’est pas connu de ce poste : la fin et les exceptions de la série sont lues au jour près. Vérifiez la dernière séance.`,
  thisAndFuture: 'une séance modifiée avec toutes les suivantes',
  twoChanges: (date: string) => `La séance du ${formatDateFr(date)} est modifiée deux fois dans l’invitation : seule la dernière modification est reprise.`,
  otherTitle: (date: string, title: string) => `La séance du ${formatDateFr(date)} s’appelle « ${title} » dans l’invitation : son titre n’est pas repris.`,
} as const;

export type InvitationRepeatRead = { ok: true; repeat: InvitationRepeat | null; problems: string[] } | { ok: false; refusal: string };

const fullTime = (t: string | null) => (t === null ? null : t.length === 5 ? `${t}:00` : t);

/** Heure d'horloge d'un fuseau (ou UTC) → instant (ms). */
function instantOf(date: string, time: string, zone: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm, ss] = time.split(':').map(Number) as [number, number, number?];
  const wall = Date.UTC(y, m - 1, d, hh, mm, ss ?? 0);
  if (zone === 'UTC') return wall;
  const guess = wall - zoneOffsetMinutes(zone, wall) * 60_000;
  return wall - zoneOffsetMinutes(zone, guess) * 60_000;
}

/** Instant → jour et heure d'horloge d'un fuseau (`undefined` : fuseau du poste). */
function wallOf(at: number, zone: string | undefined): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(at))
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}:${parts.second}` };
}

/**
 * Valeur de date ramenée au repère de la règle (le fuseau du début de l'événement : `TZID`, `UTC`, ou flottant `null`). Une valeur
 * dans un autre fuseau est convertie par l'instant ; une date seule ou une heure flottante reste telle qu'écrite.
 */
function toFrame(v: IcsDateValue, frame: string | null, unknown?: (zone: string) => void): { date: string; time: string | null } {
  if (v.time === null || v.timeZone === null || v.timeZone === frame || frame === null) return { date: v.date, time: fullTime(v.time) };
  // Fuseau inconnu du poste (nom Windows d'Outlook, par exemple) : jamais deviné ; jour tel qu'écrit, heure ignorée, et c'est dit.
  for (const zone of [v.timeZone, frame]) {
    if (zone !== 'UTC' && !isKnownTimeZone(zone)) {
      unknown?.(zone);
      return { date: v.date, time: null };
    }
  }
  return wallOf(instantOf(v.date, v.time, v.timeZone), frame === 'UTC' ? 'UTC' : frame);
}

/** Numéro de la séance (0 = la première) qui tombe le `date` du repère, ou -1 ; recherche bornée. */
function indexOf(first: string, rhythm: MeetingRhythm, date: string, limit: number): number {
  for (let k = 0; k < limit; k++) {
    const d = sessionDate(first, rhythm, k);
    if (d === date) return k;
    if (d > date) return -1;
  }
  return -1;
}

/**
 * Série d'une invitation (`e` : son événement principal ; `local` : jour et heure de la première séance tels que repris pour la
 * réunion, jour du poste pour une heure écrite en UTC ; `timeZone` : fuseau du poste, essais seulement).
 */
export function invitationRepeat(e: ParsedEvent, local: { date: string; time: string | null }, timeZone?: string): InvitationRepeatRead {
  const T = INVITATION_SERIES_TEXTS;
  const rules = e.rrules ?? [];
  if (rules.length === 0) {
    if (e.rdate) return { ok: false, refusal: T.refused('dates données une à une') };
    return { ok: true, repeat: null, problems: e.recurrenceId !== undefined ? [T.oneOfSeries] : [] };
  }
  if (rules.length > 1) return { ok: false, refusal: T.refused('plusieurs règles à la fois') };
  if (e.exrule) return { ok: false, refusal: T.refused('une règle qui retire des séances') };
  if (e.rdate) return { ok: false, refusal: T.refused('des dates ajoutées en plus de la règle') };
  const read = readRule(rules[0]!, e.date);
  if (!read.ok) return { ok: false, refusal: T.refused(read.reason) };
  if ((e.overrides ?? []).some((o) => o.recurrenceRange === 'THISANDFUTURE')) return { ok: false, refusal: T.refused(T.thisAndFuture) };
  const { rhythm } = read;
  const frame = e.timeZone;
  const startTime = fullTime(e.time);
  const problems: string[] = [];
  const unknown = (zone: string) => {
    if (!problems.includes(T.unknownZone(zone))) problems.push(T.unknownZone(zone));
  };
  // Nombre de séances : COUNT, ou séances jusqu'à UNTIL (même jour : seulement si l'heure de début n'est pas après UNTIL).
  let count: number | null = read.count ?? null;
  if (read.until) {
    const u = toFrame({ date: read.until.date, time: read.until.time, timeZone: read.until.utc ? 'UTC' : frame }, frame, unknown);
    count = 0;
    for (let k = 0; k <= SERIES_MAX_SESSIONS; k++) {
      const d = sessionDate(e.date, rhythm, k);
      if (d > u.date || (d === u.date && startTime !== null && u.time !== null && startTime > u.time)) break;
      count++;
    }
  }
  if (count !== null && count > SERIES_MAX_SESSIONS) return { ok: false, refusal: T.tooMany(read.count ?? null) };
  if (count !== null && count < 2) return { ok: true, repeat: null, problems: [T.oneSession] };
  const span = count ?? SERIES_MAX_SESSIONS;
  // Écrite en UTC : chaque séance doit tomber le même jour du poste que le rythme calculé depuis la première.
  const fromUtc = frame === 'UTC' && e.time !== null;
  if (fromUtc) {
    for (let k = 0; k < span; k++) {
      const shifted = wallOf(instantOf(sessionDate(e.date, rhythm, k), e.time!, 'UTC'), timeZone).date;
      if (shifted !== sessionDate(local.date, rhythm, k)) return { ok: false, refusal: T.dayShift };
    }
  }
  const plannedOf = (k: number) => sessionDate(local.date, rhythm, k);
  // R3 (D-481) : heures de la série, et séances aux heures propres (heure du poste qui change avec l'heure d'été, séance modifiée).
  const hours = seriesHoursOf(e, local, rhythm, span, timeZone, problems);
  const ownHours = new Map<string, MeetingHours | null>(hours?.sessions.map((x) => [x.date, x.hours]) ?? []);
  const skip = new Set<string>();
  const moves = new Map<string, string>();
  const seen = new Set<string>();
  const known = (v: IcsDateValue): number => {
    const f = toFrame(v, frame, unknown);
    const k = indexOf(e.date, rhythm, f.date, span);
    if (k === -1) problems.push(T.unknownException(f.date));
    return k;
  };
  for (const ex of e.exdates ?? []) {
    const k = known(ex);
    if (k !== -1) skip.add(plannedOf(k));
  }
  for (const o of e.overrides ?? []) {
    if (!o.recurrenceAt) {
      problems.push(T.unreadableException);
      continue;
    }
    const k = known(o.recurrenceAt);
    if (k === -1) continue;
    const planned = plannedOf(k);
    if (seen.has(planned)) problems.push(T.twoChanges(planned));
    seen.add(planned);
    if (o.status === 'CANCELLED') {
      skip.add(planned);
      moves.delete(planned);
      continue;
    }
    skip.delete(planned);
    // Nouveau jour et heure de la séance, dans le même repère que la première séance (jour du poste pour une invitation en UTC).
    const own: IcsDateValue = { date: o.date, time: o.time, timeZone: o.timeZone };
    const at = fromUtc
      ? o.time !== null && (o.timeZone === 'UTC' || (o.timeZone !== null && isKnownTimeZone(o.timeZone)))
        ? wallOf(instantOf(o.date, o.time, o.timeZone ?? 'UTC'), timeZone)
        : { date: o.date, time: fullTime(o.time) }
      : toFrame(own, frame, unknown);
    moves.delete(planned);
    if (at.date !== planned) moves.set(planned, at.date);
    const time = at.time?.slice(0, 5) ?? null;
    // R3 (D-481) : une séance à d'autres heures garde les siennes ; sinon (heures que l'outil ne sait pas reprendre), c'est dit.
    const its = hours ? sessionHoursOf(o, hours.timeZone) : null;
    if (hours && its !== undefined && its !== null && hours.end !== null) {
      ownHours.delete(planned);
      if (its.start !== hours.start || its.end !== hours.end) ownHours.set(planned, its);
    } else if (hours && o.time === null) {
      ownHours.set(planned, null);
    } else if (time !== (local.time?.slice(0, 5) ?? null)) problems.push(T.otherTime(planned, time ?? 'journée entière'));
    const title = o.summary.replace(/\s+/g, ' ').trim();
    if (title && title !== e.summary.replace(/\s+/g, ' ').trim()) problems.push(T.otherTitle(planned, title));
  }
  for (const d of skip) {
    moves.delete(d);
    ownHours.delete(d);
  }
  const end: InvitationRepeat['end'] = read.count !== undefined ? { kind: 'count', count: count! } : read.until ? { kind: 'until', until: plannedOf(count! - 1) } : { kind: 'endless' };
  return {
    ok: true,
    repeat: {
      rhythm,
      end,
      skip: [...skip].sort(),
      moves: [...moves].map(([date, to]) => ({ date, to })).sort((a, b) => a.date.localeCompare(b.date)),
      hours: hours ? { ...hours, sessions: [...ownHours].map(([date, h]) => ({ date, hours: h })).sort((a, b) => a.date.localeCompare(b.date)) } : null,
    },
    problems,
  };
}

/* ------------------------------------------------------------------ Heures (R3, D-481) */

const hhmm = (t: string) => t.slice(0, 5);

/**
 * Jour et heure d'horloge, dans le fuseau `zone`, d'une valeur de l'invitation (`value.timeZone` : `TZID`, `UTC` ou flottante
 * `null`) ; `null` : fuseau inconnu du poste (l'heure est alors reprise telle qu'écrite par l'appelant).
 */
function wallIn(value: { date: string; time: string; timeZone: string | null }, zone: string): { date: string; time: string } | null {
  if (value.timeZone === null || value.timeZone === zone) return { date: value.date, time: hhmm(value.time) };
  if (value.timeZone !== 'UTC' && !isKnownTimeZone(value.timeZone)) return null;
  const w = wallOf(instantOf(value.date, fullTime(value.time)!, value.timeZone), zone);
  return { date: w.date, time: hhmm(w.time) };
}

/**
 * Heures d'un événement (début et fin) dans le fuseau `zone` : `undefined` si elles ne tiennent pas dans un jour (fin un autre jour,
 * fin pas après le début) ; `end` `null` sans heure de fin écrite.
 */
function hoursIn(ev: Pick<ParsedEvent, 'date' | 'time' | 'timeZone' | 'endDate' | 'endTime' | 'endTimeZone'>, zone: string): { date: string; start: string; end: string | null } | undefined {
  if (ev.time === null) return undefined;
  const start = wallIn({ date: ev.date, time: ev.time, timeZone: ev.timeZone }, zone) ?? { date: ev.date, time: hhmm(ev.time) };
  if (ev.endTime === null || ev.endDate === null) return { date: start.date, start: start.time, end: null };
  const end = wallIn({ date: ev.endDate, time: ev.endTime, timeZone: ev.endTimeZone ?? ev.timeZone }, zone) ?? { date: ev.endDate, time: hhmm(ev.endTime) };
  if (end.date !== start.date || end.time <= start.time) return undefined;
  return { date: start.date, start: start.time, end: end.time };
}

/** Heures propres d'une séance modifiée seule, dans le fuseau de la série : `null` journée entière, `undefined` non reprises. */
function sessionHoursOf(o: ParsedEvent, zone: string): MeetingHours | null | undefined {
  if (o.time === null) return null;
  const h = hoursIn(o, zone);
  if (!h || h.end === null) return undefined;
  return { start: h.start, end: h.end, timeZone: zone };
}

const stationZoneOf = (station: string | undefined) => station ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * Heures de la série d'une invitation (R3, D-481) : fuseau `TZID` s'il est connu du poste, sinon celui du poste (heure flottante, ou
 * fuseau inconnu : dit). Écrite en heure universelle : heure du poste si elle est la même pour toutes les séances lues, sinon heure
 * universelle (fuseau UTC, dit). `null` : journée entière, ou heures qui ne tiennent pas dans un jour (dit).
 */
function seriesHoursOf(e: ParsedEvent, local: { date: string; time: string | null }, rhythm: MeetingRhythm, span: number, station: string | undefined, problems: string[]): InvitationHours | null {
  const T = INVITATION_SERIES_TEXTS;
  if (e.time === null) return null;
  const here = stationZoneOf(station);
  let zone: string;
  if (e.timeZone === null) zone = here;
  else if (e.timeZone === 'UTC') {
    const first = wallOf(instantOf(e.date, fullTime(e.time)!, 'UTC'), station).time;
    const varies = Array.from({ length: span }, (_, k) => wallOf(instantOf(sessionDate(e.date, rhythm, k), fullTime(e.time)!, 'UTC'), station).time).some((t) => t !== first);
    if (varies && local.date !== e.date) {
      // Heure universelle d'un autre jour que celui du poste : jamais une heure posée sur le mauvais jour.
      problems.push(T.hoursUtcOtherDay);
      return null;
    }
    zone = varies ? 'UTC' : here;
    if (varies) problems.push(T.hoursUtc(hhmm(e.time)));
  } else if (isKnownTimeZone(e.timeZone)) zone = e.timeZone;
  else {
    zone = here;
    problems.push(T.hoursUnknownZone(e.timeZone));
  }
  const h = hoursIn(e, zone);
  if (!h) {
    problems.push(T.hoursOtherDay);
    return null;
  }
  if (h.end === null) problems.push(T.hoursNoEnd);
  return { start: h.start, end: h.end, timeZone: zone, sessions: [] };
}
