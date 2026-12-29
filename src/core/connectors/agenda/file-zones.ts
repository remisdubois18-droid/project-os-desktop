/**
 * Fuseaux décrits par le fichier lui-même (D-850) : un agenda peut nommer un fuseau que le poste ne connaît pas (« Customized
 * Time Zone ») et en donner les règles dans un bloc `VTIMEZONE` (RFC 5545 § 3.6.5). Seules ces règles sont suivies : une forme
 * qui n'est pas comprise rend le fuseau inconnu, jamais approché.
 */
import { unescapeText } from '../ics';

/** Décalage (ms, positif à l'est) du fuseau à un instant. */
export type ZoneOffset = (instant: number) => number;

interface YearlyRule {
  month: number;
  /** Jour de la semaine (0 : dimanche) et rang dans le mois (`-1` : le dernier) ; `null` : jour du mois. */
  weekday: { day: number; rank: number | null } | null;
  monthDays: number[];
  until: number | null;
}

interface Observance {
  /** Premier changement, en heure civile lue comme du temps universel. */
  start: number;
  from: number;
  to: number;
  dates: number[];
  rule: YearlyRule | null;
}

const DAY = 86_400_000;
/** Un vrai fuseau en compte moins de deux cents ; au-delà, la définition n'est pas suivie. */
const MAX_CHANGES = 500;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function offsetOf(v: string): number | null {
  const m = /^([+-])(\d{2})(\d{2})(\d{2})?$/.exec(v);
  if (!m || Number(m[2]) > 23 || Number(m[3]) > 59) return null;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4] ?? 0)) * 1000;
}

function wallOf(v: string): number | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/.exec(v);
  if (!m) return null;
  const at = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4] ?? '00'}:${m[5] ?? '00'}:${m[6] ?? '00'}Z`);
  return Number.isNaN(at) ? null : at;
}

/** Règle annuelle d'un changement d'heure ; `undefined` : forme non comprise. */
function ruleOf(value: string, start: number): YearlyRule | undefined {
  const parts = new Map(value.toUpperCase().split(';').filter(Boolean).map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
  for (const k of parts.keys()) if (!['FREQ', 'INTERVAL', 'BYMONTH', 'BYDAY', 'BYMONTHDAY', 'UNTIL', 'WKST'].includes(k)) return undefined;
  // Sans mois, `BYDAY` et `BYMONTHDAY` visent l'année entière : forme laissée de côté.
  if (!parts.has('BYMONTH') && (parts.has('BYDAY') || parts.has('BYMONTHDAY'))) return undefined;
  if (parts.get('FREQ') !== 'YEARLY' || (parts.get('INTERVAL') ?? '1') !== '1') return undefined;
  const first = new Date(start);
  const month = Number(parts.get('BYMONTH') ?? first.getUTCMonth() + 1);
  if (!Number.isInteger(month) || month < 1 || month > 12) return undefined;
  const until = parts.has('UNTIL') ? wallOf(parts.get('UNTIL')!) : null;
  if (parts.has('UNTIL') && until === null) return undefined;
  const monthDays = parts.has('BYMONTHDAY') ? parts.get('BYMONTHDAY')!.split(',').map(Number) : [];
  if (monthDays.some((d) => !Number.isInteger(d) || d < 1 || d > 31)) return undefined;
  if (!parts.has('BYDAY')) return { month, weekday: null, monthDays: monthDays.length ? monthDays : [first.getUTCDate()], until };
  const day = /^([+-]?[1-5])?(SU|MO|TU|WE|TH|FR|SA)$/.exec(parts.get('BYDAY')!);
  // Un rang, ou une semaine de jours du mois (« premier dimanche à partir du 8 »), jamais les deux ni aucun.
  if (!day || (day[1] !== undefined) === monthDays.length > 0) return undefined;
  return { month, weekday: { day: WEEKDAYS.indexOf(day[2]!), rank: day[1] === undefined ? null : Number(day[1]) }, monthDays, until };
}

/** Changement de l'année, en heure civile lue comme du temps universel ; `null` : aucun cette année-là. */
function changeIn(year: number, r: YearlyRule, start: number): number | null {
  const time = ((start % DAY) + DAY) % DAY;
  const last = new Date(Date.UTC(year, r.month, 0)).getUTCDate();
  const at = (d: number) => Date.UTC(year, r.month - 1, d) + time;
  if (!r.weekday) {
    const d = r.monthDays.find((x) => x <= last);
    return d === undefined ? null : at(d);
  }
  const { day, rank } = r.weekday;
  const firstDay = new Date(Date.UTC(year, r.month - 1, 1)).getUTCDay();
  const days: number[] = [];
  for (let d = 1 + ((day - firstDay + 7) % 7); d <= last; d += 7) days.push(d);
  const d = rank === null ? days.find((x) => r.monthDays.includes(x)) : rank > 0 ? days[rank - 1] : days[days.length + rank];
  return d === undefined ? null : at(d);
}

function offsetFrom(observances: readonly Observance[]): ZoneOffset {
  const earliest = observances.reduce((a, b) => (b.start - b.from < a.start - a.from ? b : a));
  return (instant) => {
    let best = -Infinity;
    let offset = earliest.from;
    const year = new Date(instant).getUTCFullYear();
    for (const o of observances) {
      const consider = (wall: number | null) => {
        if (wall === null || wall < o.start) return;
        const at = wall - o.from;
        if (at <= instant && at > best) {
          best = at;
          offset = o.to;
        }
      };
      for (const wall of [o.start, ...o.dates]) consider(wall);
      if (!o.rule) continue;
      const { rule } = o;
      // La règle peut s'être arrêtée bien avant : la dernière année où elle vaut compte alors.
      const lastYear = rule.until === null ? year + 1 : Math.min(year + 1, new Date(rule.until).getUTCFullYear());
      for (let y = lastYear; y >= lastYear - 2; y--) {
        const wall = changeIn(y, rule, o.start);
        if (wall !== null && (rule.until === null || wall - o.from <= rule.until)) consider(wall);
      }
    }
    return offset;
  };
}

/** Fuseaux décrits dans un fichier iCalendar, par nom. Une définition incomplète ou non comprise n'y est pas. */
export function fileZones(text: string): ReadonlyMap<string, ZoneOffset> {
  const out = new Map<string, ZoneOffset>();
  if (!/^BEGIN:VTIMEZONE/im.test(text)) return out;
  let name: string | null = null;
  let found: Observance[] = [];
  let sound = false;
  let changes = 0;
  let inZone = false;
  let cur: Map<string, string[]> | null = null;
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = /^([A-Za-z0-9-]+)(?:;[^:]*)?:(.*)$/.exec(line);
    if (!m) continue;
    const [key, value] = [m[1]!.toUpperCase(), m[2]!.trim()];
    const component = value.toUpperCase();
    if (key === 'BEGIN' && component === 'VTIMEZONE') {
      [name, found, sound, changes, inZone, cur] = [null, [], true, 0, true, null];
    } else if (!inZone) continue;
    else if (key === 'END' && component === 'VTIMEZONE') {
      if (name && sound && found.length > 0 && !out.has(name)) out.set(name, offsetFrom(found));
      inZone = false;
    } else if (key === 'BEGIN') cur = new Map();
    else if (key === 'END') {
      const o = cur && observanceOf(cur);
      changes += o ? 1 + o.dates.length : 0;
      if (o && changes <= MAX_CHANGES) found.push(o);
      else sound = false;
      cur = null;
    } else if (cur) {
      const values = cur.get(key);
      if (values) values.push(value);
      else cur.set(key, [value]);
    }
    else if (key === 'TZID') name = unescapeText(value);
  }
  return out;
}

function observanceOf(p: ReadonlyMap<string, string[]>): Observance | null {
  const start = wallOf(p.get('DTSTART')?.[0] ?? '');
  const from = offsetOf(p.get('TZOFFSETFROM')?.[0] ?? '');
  const to = offsetOf(p.get('TZOFFSETTO')?.[0] ?? '');
  const rules = p.get('RRULE') ?? [];
  if (start === null || from === null || to === null || rules.length > 1 || p.has('EXDATE') || p.has('EXRULE')) return null;
  const rule = rules.length ? ruleOf(rules[0]!, start) : null;
  if (rule === undefined) return null;
  const dates = (p.get('RDATE') ?? []).flatMap((v) => v.split(',')).map((v) => wallOf(v.trim()));
  if (dates.length > MAX_CHANGES || dates.some((d) => d === null)) return null;
  return { start, from, to, dates: dates as number[], rule };
}
