/**
 * Calendrier de l'équipe dans un XML de projet (D-1239, UC-16) : sans lui, Microsoft Project emploie le sien, sans les jours fériés français ni les
 * fermetures, et déplace les tâches en recalculant. Noyau pur.
 *
 * Écrit : la semaine habituelle de la période, puis chaque jour qui s'en écarte (férié, fermeture, jour travaillé quand même, semaine sur deux). Une
 * demi-journée travaillée est une journée entière, comme le planning la compte. Chaque ressource a un calendrier, qui suit celui de l'équipe.
 */
import { escapeXml } from '../documents/xml';
import { addDays, dayNumber } from '../domain/dates';
import { frenchHolidays } from '../domain/public-holidays';
import type { TaskPause } from '../domain/task-pauses';
import { isWorkday, MAX_YEAR, type WorkCalendar } from '../domain/workdays';

const CLOSED = 'Jour non travaillé';
const WORKED = 'Jour travaillé';
const PAUSED = 'Tâche interrompue';
/** Années écrites au plus. */
const YEARS_MAX = 30;

export interface MspdiCalendar {
  /** Du lundi au dimanche : travaillé d'habitude. */
  week: boolean[];
  /** Jours qui s'écartent de la semaine habituelle, d'affilée et de même nom réunis. */
  exceptions: { from: string; to: string; name: string; working: boolean }[];
}

/** Calendrier écrit : de l'année du premier jour à la fin de l'année qui suit le dernier. */
export function mspdiCalendar(cal: WorkCalendar, first: string, last: string): MspdiCalendar {
  const from = Number(first.slice(0, 4));
  const to = Math.min(Number(last.slice(0, 4)) + 1, from + YEARS_MAX - 1, MAX_YEAR);
  const days: { iso: string; weekday: number; on: boolean }[] = [];
  const names = new Map<string, string>();
  for (let year = from; year <= to; year += 1) {
    for (const h of frenchHolidays(year, { alsaceMoselle: true })) if (!names.has(h.date)) names.set(h.date, h.label);
    for (let iso = `${year}-01-01`, end = `${year}-12-31`; iso <= end; iso = addDays(iso, 1)) {
      // 1er janvier 1970 : un jeudi (3).
      days.push({ iso, weekday: (((dayNumber(iso) + 3) % 7) + 7) % 7, on: isWorkday(cal, iso) });
      if (iso === '2999-12-31') break;
    }
  }
  const week = Array.from({ length: 7 }, (_, d) => {
    const same = days.filter((x) => x.weekday === d);
    return same.filter((x) => x.on).length * 2 >= same.length;
  });
  const exceptions: MspdiCalendar['exceptions'] = [];
  for (const d of days) {
    if (d.on === week[d.weekday]) continue;
    const name = d.on ? WORKED : (names.get(d.iso) ?? CLOSED);
    const open = exceptions.at(-1);
    if (open && open.name === name && addDays(open.to, 1) === d.iso) open.to = d.iso;
    else exceptions.push({ from: d.iso, to: d.iso, name, working: d.on });
  }
  return { week, exceptions };
}

const HOURS = '<WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>12:00:00</ToTime></WorkingTime><WorkingTime><FromTime>13:00:00</FromTime><ToTime>17:00:00</ToTime></WorkingTime></WorkingTimes>';
const working = (on: boolean): string => `<DayWorking>${on ? 1 : 0}</DayWorking>`;
const period = (e: { from: string; to: string }): string => `<TimePeriod><FromDate>${e.from}T00:00:00</FromDate><ToDate>${e.to}T23:59:00</ToDate></TimePeriod>`;

/** Réglages du projet qui vont avec le calendrier : journée de 8 h, de 8 h à 17 h, comme les dates écrites. */
export const calendarSettingsXml = (c: MspdiCalendar): string =>
  `<CalendarUID>1</CalendarUID><DefaultStartTime>08:00:00</DefaultStartTime><DefaultFinishTime>17:00:00</DefaultFinishTime><MinutesPerDay>480</MinutesPerDay><MinutesPerWeek>${480 * Math.max(1, c.week.filter(Boolean).length)}</MinutesPerWeek>`;

/** Identifiant du calendrier de la ressource de rang `k`. */
export const resourceCalendarUid = (k: number): number => k + 2;

/** Le calendrier de l'équipe, fermé aussi pendant ces arrêts. */
function closedDuring(c: MspdiCalendar, pauses: readonly TaskPause[]): MspdiCalendar {
  // Une exception de l'équipe pendant l'arrêt s'efface devant lui : deux exceptions d'un même jour ne se lisent pas.
  const rest = pauses.reduce<MspdiCalendar['exceptions']>(
    (all, p) => all.flatMap((e) => [...(e.from < p.from ? [{ ...e, to: e.to < p.from ? e.to : addDays(p.from, -1) }] : []), ...(e.to > p.to ? [{ ...e, from: e.from > p.to ? e.from : addDays(p.to, 1) }] : [])]),
    c.exceptions,
  );
  return { week: c.week, exceptions: [...rest, ...pauses.map((p) => ({ from: p.from, to: p.to, name: PAUSED, working: false }))].sort((a, b) => (a.from < b.from ? -1 : 1)) };
}

/** `paused` (D-1557) : tâches interrompues, chacune avec son calendrier, écrits après ceux des ressources. */
export function calendarsXml(team: MspdiCalendar, resources: readonly { name: string }[], paused: readonly { name: string; pauses: readonly TaskPause[] }[] = []): string {
  // `DayType` : 1 dimanche à 7 samedi ; 0 : une période (anciennes versions), que `Exceptions` donne aussi, avec son nom.
  const body = (c: MspdiCalendar): string => {
    const week = [6, 0, 1, 2, 3, 4, 5].map((d, k) => `<WeekDay><DayType>${k + 1}</DayType>${working(c.week[d]!)}${c.week[d] ? HOURS : ''}</WeekDay>`).join('');
    const old = c.exceptions.map((e) => `<WeekDay><DayType>0</DayType>${working(e.working)}${period(e)}${e.working ? HOURS : ''}</WeekDay>`).join('');
    const exceptions = c.exceptions
      .map(
        (e) =>
          `<Exception><EnteredByOccurrences>0</EnteredByOccurrences>${period(e)}<Occurrences>${dayNumber(e.to) - dayNumber(e.from) + 1}</Occurrences><Name>${escapeXml(e.name)}</Name><Type>1</Type>${working(e.working)}${e.working ? HOURS : ''}</Exception>`,
      )
      .join('');
    return `<WeekDays>${week}${old}</WeekDays>${exceptions ? `<Exceptions>${exceptions}</Exceptions>` : ''}`;
  };
  const own = resources
    .map((r, k) => `<Calendar><UID>${resourceCalendarUid(k)}</UID><Name>${escapeXml(r.name)}</Name><IsBaseCalendar>0</IsBaseCalendar><BaseCalendarUID>1</BaseCalendarUID></Calendar>`)
    .join('');
  const base = (uid: number, name: string, c: MspdiCalendar): string => `<Calendar><UID>${uid}</UID><Name>${escapeXml(name)}</Name><IsBaseCalendar>1</IsBaseCalendar><BaseCalendarUID>-1</BaseCalendarUID>${body(c)}</Calendar>`;
  const ofTasks = paused.map((t, n) => base(resourceCalendarUid(resources.length + n), t.name, closedDuring(team, t.pauses))).join('');
  return `<Calendars>${base(1, 'Standard', team)}${own}${ofTasks}</Calendars>`;
}
