/**
 * Ajout rapide en français (D-563, UC-16) : « Appeler Paul demain #SITE @Marie !haute 30 min ». Fonction pure ; ce qui est reconnu est rendu
 * avec sa place dans le texte, pour que l'écran le montre et que la personne puisse le refuser. Rien n'est deviné : un mot incertain reste
 * dans le titre.
 */
import { readDates } from './quick-date';
import { readDurations } from './quick-duration';
import { readRepeat, startRepeat } from './quick-repeat';
import { readTimes } from './quick-time';
import { clockIn } from '../meetings/order';
import type { RepeatRule } from './automation-dates';
import { splitWords } from './quick-words';
import { searchFold } from './search-text';

export type QuickKind = 'date' | 'project' | 'person' | 'priority' | 'minutes' | 'repeat' | 'time';

interface Found {
  start: number;
  end: number;
}
/** L'heure lue (D-1391). `day` : le jour où elle vaut, celui de la phrase, sinon aujourd'hui. `minutes` : durée d'une plage. `past` : déjà passée. */
export interface QuickTime {
  kind: 'time';
  /** « 14:00 ». */
  time: string;
  minutes: number | null;
  day: string;
  past: boolean;
}
export type QuickPart = Found & (QuickTime | { kind: 'date'; date: string } | { kind: 'project'; id: string; name: string } | { kind: 'person'; name: string } | { kind: 'priority' } | { kind: 'minutes'; minutes: number } | { kind: 'repeat'; rule: RepeatRule; /** Première date : celle de la phrase, sinon celle que la répétition donne. */ first: string });

export interface QuickAdd {
  /** Le texte sans ce qui a été reconnu. */
  title: string;
  parts: QuickPart[];
  /** « #… » ou « @… » qui ne désigne rien de connu, ou plusieurs choses : dit à la personne, gardé dans le titre. */
  unknown: string[];
  /** « à 3 h » : du matin ou de l'après-midi ? Dit à la personne, gardé dans le titre. */
  unsure: string[];
}

export interface QuickContext {
  today: string;
  /** L'instant présent (millisecondes) : « dans une heure » se compte de là. Absent : cette tournure reste dans le titre. */
  now?: number | undefined;
  /** Fuseau du poste ; absent : celui du système. */
  zone?: string | undefined;
  projects: readonly { id: string; name: string; code?: string | null }[];
  people: readonly string[];
  /** Morceaux refusés par la personne (texte exact) : ils restent dans le titre. */
  refused?: readonly string[];
}

const two = (n: number) => String(n).padStart(2, '0');
const PRIORITY_RULE = /(?<![\p{L}\p{N}!])(?:!(?:haute|urgente?|important[e]?)|!{2,3})(?![\p{L}\p{N}!])/giu;

/**
 * Texte sans accents ni majuscules, **de même longueur** : une place y vaut la même place dans le texte saisi (`searchFold` peut changer la
 * longueur, d'où ce repli signe par signe).
 */
function sameLengthFold(text: string): string {
  let out = '';
  for (const ch of text) {
    const f = searchFold(ch);
    out += f.length === ch.length ? f : ch.toLowerCase().length === ch.length ? ch.toLowerCase() : ch;
  }
  return out;
}

export function parseQuickAdd(text: string, ctx: QuickContext): QuickAdd {
  const found: QuickPart[] = [];
  const unknown: string[] = [];
  const refused = new Set(ctx.refused ?? []);
  const open = (part: Found) => found.every((p) => part.end <= p.start || part.start >= p.end) && !refused.has(text.slice(part.start, part.end));

  mark('#', () => ctx.projects.flatMap((p) => [p.code ?? '', p.name].filter(Boolean).map((n) => ({ name: n, key: p.id, part: { kind: 'project', id: p.id, name: p.name } as const }))));
  mark('@', () => ctx.people.map((name) => ({ name, key: name, part: { kind: 'person', name } as const })));
  for (const m of text.matchAll(PRIORITY_RULE)) {
    const part: QuickPart = { kind: 'priority', start: m.index, end: m.index + m[0].length };
    if (open(part)) {
      found.push(part);
      break;
    }
  }
  const words = splitWords(text);
  const dates = readDates(words, text, ctx.today);
  const durations = readDurations(words, dates);
  // Avant les dates : « lundi » de « un lundi sur deux » n'est pas une échéance.
  const span = readRepeat(words, new Set([...dates, ...durations].map((d) => d.from)));
  const repeat = span && open(placeOf(span)) ? { r: span, place: placeOf(span) } : null;
  if (repeat) found.push({ kind: 'repeat', ...repeat.place, ...started(repeat.r, ctx.today) });
  // « chaque lundi à 9h » : le lundi de la répétition n'est pas une date restée en doute.
  const named = repeat ? [...dates.filter((d) => d.to <= repeat.r.from || d.from >= repeat.r.to), { from: repeat.r.from, to: repeat.r.to, date: started(repeat.r, ctx.today).first }] : dates;
  const times = readTimes(words, text, named, durations);
  only(dates.flatMap((d) => (d.date === null ? [] : [{ kind: 'date' as const, date: d.date, ...placeOf(d) }])), (p) => p.date);
  only(durations.flatMap((d) => (d.minutes === null ? [] : [{ kind: 'minutes' as const, minutes: d.minutes, ...placeOf(d) }])), (p) => p.minutes);

  if (repeat) {
    const date = found.find((p) => p.kind === 'date')?.date;
    const at = found.findIndex((p) => p.kind === 'repeat');
    if (date !== undefined) found[at] = { kind: 'repeat', ...repeat.place, ...started(repeat.r, date) };
  }
  const dated = found.find((p) => p.kind === 'repeat')?.first ?? found.find((p) => p.kind === 'date')?.date;
  const now = ctx.now === undefined ? null : clockIn(new Date(ctx.now), ctx.zone);
  only(times.flatMap((t) => timeOf(t) ?? []), (p) => `${p.day} ${p.time} ${p.minutes}`);
  // « de 14 h à 15 h 30, 2 h » : la plage dit déjà la durée.
  const range = found.find((p) => p.kind === 'time')?.minutes ?? null;
  const parts = range === null ? found : found.filter((p) => p.kind !== 'minutes');
  parts.sort((a, b) => a.start - b.start);
  return { title: titleOf(text, parts), parts, unknown, unsure: times.filter((t) => t.unsure).map((t) => text.slice(placeOf(t).start, placeOf(t).end)) };

  function timeOf(t: ReturnType<typeof readTimes>[number]): (Found & QuickTime) | null {
    if (t.delay !== null && ctx.now !== undefined) {
      // Compté en minutes vraies : la nuit du changement d'heure, « dans deux heures » reste deux heures plus tard.
      const then = clockIn(new Date(ctx.now + t.delay * 60_000), ctx.zone);
      // « demain dans une heure » : lequel des deux ?
      return dated === undefined || dated === then.date ? { kind: 'time', time: then.time, minutes: null, day: then.date, past: false, ...placeOf(t) } : null;
    }
    if (t.at === null) return null;
    const time = clockText(t.at);
    const day = dated ?? ctx.today;
    return { kind: 'time', time, minutes: t.minutes, day, past: now !== null && `${day} ${time}` < `${now.date} ${now.time}`, ...placeOf(t) };
  }

  function started(r: Parameters<typeof startRepeat>[0], from: string): { rule: RepeatRule; first: string } {
    const { date, rule } = startRepeat(r, from);
    return { rule, first: date };
  }
  function placeOf(span: { from: number; to: number }): Found {
    return { start: words[span.from]!.start, end: words[span.to - 1]!.end };
  }
  /** Deux dates différentes, ou deux durées : laquelle est la bonne ? Aucune n'est prise. */
  function only<P extends QuickPart>(all: P[], valueOf: (part: P) => unknown): void {
    const kept = all.filter(open);
    if (kept[0] && new Set(kept.map(valueOf)).size === 1) found.push(kept[0]);
  }
  /** Premier « # » ou « @ » qui commence un mot ; un seul de chaque compte. */
  function mark(sign: string, load: () => readonly { name: string; key: string; part: { kind: 'project'; id: string; name: string } | { kind: 'person'; name: string } }[]): void {
    const at = [...text.matchAll(new RegExp(`(?<=^|[\\s([{«“",;:])${sign}([\\p{L}\\p{N}][\\p{L}\\p{N}_.'’-]*)`, 'gu'))];
    if (at.length === 0) return;
    const names = load().map((x) => {
      const n = sameLengthFold(x.name);
      return { ...x, n, starts: [n, ...n.split(/[\s'’-]+/)] };
    });
    const folded = sameLengthFold(text);
    for (const m of at) {
      const raw = m[1]!.replace(/[.'’-]+$/, '');
      if (refused.has(sign + raw)) continue;
      const hit = longest(names, folded, m.index + 1, sameLengthFold(raw));
      if (hit) {
        const place = { start: m.index, end: m.index + 1 + hit.length };
        if (open(place)) found.push({ ...hit.value.part, ...place });
        return;
      }
      if (!unknown.includes(sign + raw)) unknown.push(sign + raw);
    }
  }
}

interface Named {
  n: string;
  key: string;
  /** Le nom, puis chacun de ses mots. */
  starts: readonly string[];
}
/** Nom écrit en entier (le plus long gagne), sinon un début de mot qui ne désigne qu'une seule chose ; `null` : rien, ou plusieurs. */
function longest<T extends Named>(all: readonly T[], text: string, at: number, raw: string): { value: T; length: number } | null {
  const whole = all.filter((x) => text.startsWith(x.n, at) && !/[\p{L}\p{N}]/u.test(text.charAt(at + x.n.length))).sort((a, b) => b.n.length - a.n.length);
  if (whole[0]) return new Set(whole.filter((x) => x.n.length === whole[0]!.n.length).map((x) => x.key)).size === 1 ? { value: whole[0], length: whole[0].n.length } : null;
  const starts = all.filter((x) => x.starts.some((w) => w.startsWith(raw)));
  return new Set(starts.map((x) => x.key)).size === 1 ? { value: starts[0]!, length: raw.length } : null;
}

/** Le texte sans les morceaux reconnus : ni parenthèses vides, ni virgule en double ou au bord. */
function titleOf(text: string, parts: readonly Found[]): string {
  const GONE = '\u0000';
  let left = '';
  let at = 0;
  for (const p of parts) {
    left += text.slice(at, p.start) + GONE;
    at = p.end;
  }
  // « ~2h » part avec son signe.
  left = (left + text.slice(at)).replace(/\s+/g, ' ').replace(/[~≈] ?\u0000/g, GONE);
  for (let before = ''; before !== left; ) {
    before = left;
    left = left.replace(/[([{«“"][ ,;]*\u0000[\u0000 ,;]*[)\]}»”"]/g, GONE);
  }
  const title = left.split(/ ?\u0000[\u0000 ]*/).reduce((a, b) => {
    if (a === '') return b.replace(/^[/|→•] /, '');
    if (b === '') return a.replace(/ [/|→•]$/, '');
    // Un séparateur ne reste ni en double, ni au bord d'une parenthèse ou devant un point.
    const rest = /[([{]$/.test(a) ? b.replace(/^[ ,;:]+/, '') : /(?:[,;:]| [-–—])$/.test(a) ? b.replace(/^(?:[,;]|[-–—] ) ?/, '') : b;
    const start = /^[.…!?)\]}»”]+(?: |$)/.test(rest) ? a.replace(/[ ,;:–—-]+$/, '') : a;
    return `${start}${/^[,.…)\]}]+(?: |$)/.test(rest) || /[([{]$/.test(start) ? '' : ' '}${rest}`;
  });
  return title.replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '');
}

/** Minute de la journée écrite « 14:05 ». */
export const clockText = (minute: number): string => `${two(Math.floor(minute / 60))}:${two(minute % 60)}`;

/** « 45 min », « 1 h », « 2 h 30 ». */
export function minutesText(minutes: number): string {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${two(m)}`;
}

/** Une durée saisie tient dans une journée. */
export const MINUTES_MAX = 24 * 60;
export const TOO_LONG = 'Une durée ne dépasse pas 24 heures.';

/** Durée saisie (« 45 », « 45 min », « 1h30 », « 1,5 h ») en minutes ; `null` : illisible, ou trop longue (`readDuration` les distingue). */
export function readMinutes(text: string): number | null {
  const n = readDuration(text);
  return n !== null && n <= MINUTES_MAX ? n : null;
}

/** La même, sans borne : « 30 h » se lit, même si rien ne l'accepte. */
export function readDuration(text: string): number | null {
  const t = text.trim().toLowerCase().replace(',', '.');
  const hm = /^(\d{1,3})\s*h(?:eures?)?\s*(?:([0-5]?\d)(?:\s*(?:min|mn))?)?$/.exec(t);
  const dec = /^(\d{1,3}\.\d+)\s*h(?:eures?)?$/.exec(t);
  const min = /^(\d{1,5})\s*(?:min(?:utes?)?|mn)?$/.exec(t);
  const n = hm ? Number(hm[1]) * 60 + Number(hm[2] ?? 0) : dec ? Math.round(Number(dec[1]) * 60) : min ? Number(min[1]) : 0;
  return n > 0 ? n : null;
}
