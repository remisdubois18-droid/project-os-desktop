/**
 * Tâches interrompues d'un XML de projet (D-1526 ; UC-06, UC-16). Noyau pur, en lecture seule.
 *
 * Microsoft Project peut arrêter une tâche, puis la reprendre plus tard : elle garde sa durée, et ses dates s'écartent. Le fichier ne le dit nulle part en
 * clair. Cela se voit au temps de travail entre le début et la fin, plus long que la durée d'un jour ou davantage. Il se compte dans les calendriers du
 * fichier : celui de la tâche ou du projet, puis celui de chaque ressource affectée. Le plus petit écart l'emporte : un congé n'est pas une interruption.
 */
import { elements, firstElement, innerText, type XmlElement } from '../documents/xml';
import { holidayDates } from '../domain/public-holidays';

/** Tâche arrêtée puis reprise. */
export interface Interruption {
  /** Jours de travail du début à la fin, arrêts compris ; absent : le fichier donne les arrêts sans calendrier. */
  taken?: number;
  /** Arrêts d'un jour ou plus, du premier au dernier jour sans travail ; absent : le fichier ne les situe pas. */
  stops?: { from: string; to: string }[];
}

/** Plage travaillée d'une journée, en minutes depuis minuit. */
type Range = readonly [number, number];
type Week = (readonly Range[] | null)[];

interface FileException {
  from: number;
  to: number;
  ranges: readonly Range[];
  /** Faux : ce jour de la période n'est pas concerné (exception qui revient). */
  on: (day: number) => boolean;
}

interface FileCalendar {
  base: string;
  week: Week;
  weeks: { from: number; to: number; week: Week }[];
  exceptions: FileException[];
}

const DAY_MS = 86_400_000;
/** Bornes : un fichier fait pour cela ne doit pas occuper l'ordinateur. Au-delà, rien n'est signalé. */
const MAX_SPAN_DAYS = 40_000;
const MAX_STEPS = 30_000_000;

const text = (e: XmlElement | undefined, name: string): string => {
  const c = e ? firstElement(e, name) : undefined;
  return c ? innerText(c).trim() : '';
};
const isoOf = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);
/** 0 : dimanche. */
const weekday = (day: number): number => (((day + 4) % 7) + 7) % 7;

/** « 2027-01-04T08:00:00 » : jour compté depuis 1970, et minute dans ce jour. */
function stamp(value: string): { day: number; minute: number } | null {
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value);
  const day = m ? Date.parse(m[1]!) / DAY_MS : Number.NaN;
  return m && Number.isInteger(day) ? { day, minute: Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) } : null;
}

function rangesOf(day: XmlElement, usual: readonly Range[]): readonly Range[] {
  if (text(day, 'DayWorking') === '0') return [];
  const minutes = (v: string) => /^(\d{2}):(\d{2})/.exec(v);
  const read = elements(firstElement(day, 'WorkingTimes') ?? day, 'WorkingTime').flatMap((w): Range[] => {
    const [a, b] = [minutes(text(w, 'FromTime')), minutes(text(w, 'ToTime'))];
    if (!a || !b) return [];
    const from = Number(a[1]) * 60 + Number(a[2]);
    const to = Number(b[1]) * 60 + Number(b[2]);
    // Minuit, ou une nuit de travail : jusqu'à la fin du jour.
    return [[from, to > from ? to : 1440]];
  });
  return read.length ? read : usual;
}

function weekOf(days: readonly XmlElement[], usual: readonly Range[]): Week {
  const week: Week = Array.from({ length: 7 }, () => null);
  for (const d of days) {
    const at = Number(text(d, 'DayType')) - 1;
    if (at >= 0 && at < 7) week[at] = rangesOf(d, usual);
  }
  return week;
}

const period = (e: XmlElement): { from: number; to: number } | null => {
  const t = firstElement(e, 'TimePeriod');
  const [from, to] = [stamp(text(t, 'FromDate')), stamp(text(t, 'ToDate'))];
  return from && to ? { from: from.day, to: to.day } : null;
};

/** Jours visés par une exception qui revient (`Type` 1 à 7). Dans le doute, un jour de trop : mieux vaut manquer une interruption qu'en inventer une. */
function recurrence(e: XmlElement, from: number): (day: number) => boolean {
  const n = (name: string) => Number(text(e, name) || 0);
  const every = Math.max(1, n('Period'));
  const date = (day: number) => new Date(day * DAY_MS);
  const [month, monthDay, item, position, mask] = [n('Month'), n('MonthDay'), n('MonthItem'), n('MonthPosition'), n('DaysOfWeek')];
  const placed = (day: number) => {
    const at = date(day).getUTCDate();
    const inWeek = position >= 4 ? date(day + 7).getUTCDate() <= 7 : Math.ceil(at / 7) === position + 1;
    return inWeek && (item < 3 || weekday(day) === item - 3);
  };
  switch (text(e, 'Type')) {
    case '2':
      return (day) => date(day).getUTCMonth() === month && date(day).getUTCDate() === monthDay;
    case '3':
      return (day) => date(day).getUTCMonth() === month && placed(day);
    case '4':
      return (day) => date(day).getUTCDate() === monthDay;
    case '5':
      return placed;
    case '6':
      return (day) => (mask & (1 << weekday(day))) !== 0;
    default:
      return every === 1 ? () => true : (day) => (day - from) % every === 0;
  }
}

function calendarOf(c: XmlElement, usual: readonly Range[]): FileCalendar {
  const days = elements(firstElement(c, 'WeekDays') ?? c, 'WeekDay');
  const newer = firstElement(c, 'Exceptions');
  // Les fichiers d'avant 2007 rangent les exceptions parmi les jours (`DayType` 0) ; les suivants les y répètent.
  const listed = newer ? elements(newer, 'Exception') : days.filter((d) => text(d, 'DayType') === '0');
  return {
    base: text(c, 'BaseCalendarUID'),
    week: weekOf(days, usual),
    weeks: elements(firstElement(c, 'WorkWeeks') ?? c, 'WorkWeek').flatMap((w) => {
      const p = period(w);
      return p ? [{ ...p, week: weekOf(elements(firstElement(w, 'WeekDays') ?? w, 'WeekDay'), usual) }] : [];
    }),
    exceptions: listed.flatMap((e) => {
      const p = period(e);
      return p ? [{ ...p, ranges: rangesOf(e, usual), on: newer ? recurrence(e, p.from) : () => true }] : [];
    }),
  };
}

export interface InterruptionTask {
  start: string;
  finish: string;
  durationMinutes: number;
  /** `CalendarUID` de la tâche ; vide ou inconnu : celui du projet. */
  calendar: string;
  /** `CalendarUID` des ressources affectées. */
  resourceCalendars: readonly string[];
  /** Affectations de la tâche, d'où viennent les jours travaillés (`TimephasedData`). */
  assignments: readonly XmlElement[];
}

/** Entre deux identifiants : le temps commun à deux calendriers. */
const BOTH = '\n';

/** Lecture des interruptions d'un fichier. `day` : horaire ordinaire du projet, en minutes. */
export function interruptionReader(root: XmlElement, minutesPerDay: number, day: { opens: number; closes: number }): (t: InterruptionTask) => Interruption | null {
  const pause = day.opens < 720 && day.closes > 720 ? Math.max(0, day.closes - day.opens - minutesPerDay) : 0;
  const usual: readonly Range[] = pause > 0 ? [[day.opens, 720], [720 + pause, day.closes]] : [[day.opens, Math.max(day.closes, day.opens + 1)]];
  const calendars = new Map(elements(firstElement(root, 'Calendars') ?? root, 'Calendar').map((c) => [text(c, 'UID'), calendarOf(c, usual)] as const));
  const projectCalendar = text(root, 'CalendarUID');
  let steps = 0;

  const chainOf = (uid: string): FileCalendar[] => {
    const chain: FileCalendar[] = [];
    for (let c = calendars.get(uid); c && !chain.includes(c) && chain.length < 5; c = calendars.get(c.base)) chain.push(c);
    return chain;
  };
  const holidays = new Map<number, Set<string>>();
  /** Fichier sans calendrier : du lundi au vendredi, hors jours fériés. */
  const ordinary = (d: number): readonly Range[] => {
    if (weekday(d) === 0 || weekday(d) === 6) return [];
    const iso = isoOf(d);
    const year = Number(iso.slice(0, 4));
    let off = holidays.get(year);
    if (!off) holidays.set(year, (off = new Set(holidayDates(year))));
    return off.has(iso) ? [] : usual;
  };
  const rangesFor = (chain: readonly FileCalendar[], d: number): readonly Range[] => {
    if (chain.length === 0) return ordinary(d);
    for (const c of chain) {
      const e = c.exceptions.find((x) => x.from <= d && d <= x.to && x.on(d));
      if (e) return e.ranges;
    }
    const at = weekday(d);
    for (const c of chain) {
      const w = c.weeks.find((x) => x.from <= d && d <= x.to && x.week[at] !== null);
      if (w) return w.week[at]!;
    }
    for (const c of chain) if (c.week[at]) return c.week[at]!;
    return at === 0 || at === 6 ? [] : usual;
  };

  /** Journées d'un calendrier, déroulées une fois puis gardées. */
  const unrolled = new Map<string, { chain: FileCalendar[]; other: string | undefined; days: Map<number, readonly Range[]> }>();
  const dayRanges = (uid: string, d: number): readonly Range[] => {
    let c = unrolled.get(uid);
    if (!c) {
      const [one, other] = uid.split(BOTH);
      unrolled.set(uid, (c = { chain: chainOf(one!), other, days: new Map() }));
    }
    let r = c.days.get(d);
    if (!r) {
      steps += 1 + c.chain.reduce((n, x) => n + x.exceptions.length + x.weeks.length, 0);
      r = rangesFor(c.chain, d);
      if (c.other !== undefined) {
        const theirs = dayRanges(c.other, d);
        r = r.flatMap(([a, b]) => theirs.flatMap(([x, y]): Range[] => (Math.min(b, y) > Math.max(a, x) ? [[Math.max(a, x), Math.min(b, y)]] : [])));
      }
      c.days.set(d, r);
    }
    return r;
  };
  type Stamp = { day: number; minute: number };
  const workedOn = (uid: string, d: number, a: Stamp, b: Stamp): number => {
    const from = d === a.day ? a.minute : 0;
    const to = d === b.day ? b.minute : 1440;
    return dayRanges(uid, d).reduce((n, [x, y]) => n + Math.max(0, Math.min(y, to) - Math.max(x, from)), 0);
  };
  /** Minutes de travail entre deux heures ; `null` : calcul trop long. */
  const between = (uid: string, a: Stamp, b: Stamp): number | null => {
    if (b.day - a.day > MAX_SPAN_DAYS) return null;
    let n = 0;
    for (let d = a.day; d <= b.day; d++) {
      if (++steps > MAX_STEPS) return null;
      n += workedOn(uid, d, a, b);
    }
    return n;
  };

  /** Arrêts d'après les jours travaillés du fichier ; `undefined` : il ne les donne pas, ou pas du premier au dernier jour. */
  const stopsOf = (uids: readonly string[], assignments: readonly XmlElement[], a: Stamp, b: Stamp): Interruption['stops'] => {
    const worked = new Set<number>();
    for (const data of assignments.flatMap((x) => elements(x, 'TimephasedData'))) {
      // 1 : travail restant ; 2 : travail fait. Un jour d'arrêt y vaut zéro.
      if (!/^[12]$/.test(text(data, 'Type')) || !/[1-9]/.test(text(data, 'Value'))) continue;
      const [x, y] = [stamp(text(data, 'Start')), stamp(text(data, 'Finish'))];
      if (!x || !y || y.day < x.day || y.day - x.day > 400 || (steps += y.day - x.day + 1) > MAX_STEPS) return undefined;
      const on = Array.from({ length: y.day - x.day + 1 }, (_, i) => x.day + i).filter((d) => uids.some((u) => workedOn(u, d, x, y) > 0));
      // Travail un jour chômé : celui où tombe le milieu de la période.
      for (const d of on.length ? on : [Math.floor((x.day + y.day) / 2 + (x.minute + y.minute) / 2880)]) worked.add(d);
    }
    // Jours ouvrés sans travail, réunis en arrêts : un jour travaillé ferme l'arrêt en cours.
    const stops: { from: number; to: number; closed: boolean }[] = [];
    let begun = false;
    for (let d = a.day; d <= b.day; d++) {
      const last = stops.at(-1);
      if (worked.has(d)) {
        begun = true;
        if (last) last.closed = true;
      } else if (workedOn(uids[0]!, d, a, b) > 0) {
        if (!begun) return undefined;
        if (last && !last.closed) last.to = d;
        else stops.push({ from: d, to: d, closed: false });
      }
    }
    return stops.length > 0 && stops.at(-1)!.closed ? stops.map((s) => ({ from: isoOf(s.from), to: isoOf(s.to) })) : undefined;
  };

  return (t) => {
    const [a, b] = [stamp(t.start), stamp(t.finish)];
    if (!a || !b || b.day <= a.day || !(t.durationMinutes > 0)) return null;
    const own = calendars.has(t.calendar) ? t.calendar : projectCalendar;
    const enough = 0.95 * minutesPerDay;
    let least = Infinity;
    // Une tâche qui a son propre calendrier avance quand lui et la personne travaillent tous les deux.
    const common = own === t.calendar ? `${own}${BOTH}` : '';
    const uids = [own, ...new Set(t.resourceCalendars.filter((u) => u !== own && calendars.has(u)).map((u) => `${common}${u}`))];
    for (const uid of uids) {
      const spent = between(uid, a, b);
      if (spent === null) return null;
      least = Math.min(least, spent);
      if (least - t.durationMinutes < enough) return null;
    }
    const stops = stopsOf(uids, t.assignments, a, b);
    return { taken: Math.round((least * 100) / minutesPerDay) / 100, ...(stops ? { stops } : {}) };
  };
}

/** Arrêts entre des périodes travaillées (`.mpp`), en jours entiers et hors fins de semaine. */
export function stopsBetween(worked: readonly { from: string; to: string }[]): Interruption['stops'] {
  const parts = worked.flatMap((w) => {
    const [a, b] = [stamp(w.from), stamp(w.to)];
    return a && b ? [{ a, b }] : [];
  });
  return parts.slice(1).flatMap((next, i) => {
    let [from, to] = [parts[i]!.b.day + 1, next.a.day - 1];
    while (from <= to && [0, 6].includes(weekday(from))) from++;
    while (from <= to && [0, 6].includes(weekday(to))) to--;
    return from <= to ? [{ from: isoOf(from), to: isoOf(to) }] : [];
  });
}
