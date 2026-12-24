/**
 * Ajout rapide en français (D-563, UC-16) : « Appeler Paul demain #SITE @Marie !haute 30 min ». Fonction pure ; ce qui est reconnu est rendu
 * avec sa place dans le texte, pour que l'écran le montre et que la personne puisse le refuser. Rien n'est deviné : un mot incertain reste
 * dans le titre.
 */
import { addDays, isIsoDate } from './dates';
import { searchFold } from './search-text';

export type QuickKind = 'date' | 'project' | 'person' | 'priority' | 'minutes';

interface Found {
  start: number;
  end: number;
}
export type QuickPart = Found & ({ kind: 'date'; date: string } | { kind: 'project'; id: string; name: string } | { kind: 'person'; name: string } | { kind: 'priority' } | { kind: 'minutes'; minutes: number });

export interface QuickAdd {
  /** Le texte sans ce qui a été reconnu. */
  title: string;
  parts: QuickPart[];
  /** « #… » ou « @… » qui ne désigne rien de connu, ou plusieurs choses : dit à la personne, gardé dans le titre. */
  unknown: string[];
}

export interface QuickContext {
  today: string;
  projects: readonly { id: string; name: string; code?: string | null }[];
  people: readonly string[];
  /** Morceaux refusés par la personne (texte exact) : ils restent dans le titre. */
  refused?: readonly string[];
}

const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const COUNTS: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };

const two = (n: number) => String(n).padStart(2, '0');
const isoOf = (y: number, m: number, d: number): string | null => {
  const iso = `${y}-${two(m)}-${two(d)}`;
  return isIsoDate(iso) ? iso : null;
};
const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Même jour, `n` mois plus tard, ramené à la fin d'un mois plus court. */
function addMonths(iso: string, n: number): string {
  const [y, m, d] = parts(iso);
  const at = y * 12 + (m - 1) + n;
  const [ny, nm] = [Math.floor(at / 12), (at % 12) + 1];
  return `${ny}-${two(nm)}-${two(Math.min(d, lastDay(ny, nm)))}`;
}
/** Prochain jour de la semaine, jamais aujourd'hui. */
const nextWeekday = (today: string, day: number) => addDays(today, (day - weekday(today) + 7) % 7 || 7);
/** Jour et mois sans année : cette année, ou la suivante si la date est passée. */
function nextDate(today: string, day: number, month: number): string | null {
  const [y] = parts(today);
  const now = isoOf(y, month, day);
  return now && now >= today ? now : (isoOf(y + 1, month, day) ?? null);
}

/** Bords d'un mot : ni une lettre ni un chiffre de chaque côté. */
const word = (body: string) => new RegExp(`(?<![\\p{L}\\p{N}/-])(?:${body})(?![\\p{L}\\p{N}/])`, 'giu');
/** « pour », « avant »… partent avec la date. « de » et « du » n'y sont pas : « le compte rendu de lundi » parle d'un jour passé. */
const LEAD = "(?:(?:pour|avant|d['’]ici)\\s+)?(?:(?:a|au|le|la)\\s+)?";
const NOT_OF = "(?<!(?:^|\\s)(?:de|du|des)\\s+)(?<!\\bd['’])";

type DateRule = [RegExp, (m: RegExpMatchArray, today: string) => string | null];
const COUNT = `\\d{1,3}|${Object.keys(COUNTS).join('|')}`;
const DATE_RULES: DateRule[] = [
  [word(`${NOT_OF}${LEAD}(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`), (m, t) => (m[3] ? isoOf(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1])) : nextDate(t, Number(m[1]), Number(m[2])))],
  [
    word(`${NOT_OF}${LEAD}(?:(?:${DAYS.join('|')})\\s+)?(\\d{1,2}|1er)\\s+(${MONTHS.join('|')})(?:\\s+(\\d{4}))?`),
    (m, t) => {
      const [d, month] = [parseInt(m[1]!, 10), MONTHS.indexOf(m[2]!) + 1];
      return m[3] ? isoOf(Number(m[3]), month, d) : nextDate(t, d, month);
    },
  ],
  [word(`${NOT_OF}${LEAD}apres[- ]demain`), (_m, t) => addDays(t, 2)],
  [word(`${NOT_OF}${LEAD}demain`), (_m, t) => addDays(t, 1)],
  [word(`${NOT_OF}(?:(?:pour|avant)\\s+)?aujourd['’]hui`), (_m, t) => t],
  [
    word(`dans\\s+(${COUNT})\\s+(jours?|semaines?|mois)`),
    (m, t) => {
      const n = COUNTS[m[1]!] ?? Number(m[1]);
      return n < 1 ? null : m[2]!.startsWith('jour') ? addDays(t, n) : m[2]!.startsWith('semaine') ? addDays(t, 7 * n) : addMonths(t, n);
    },
  ],
  [word(`${NOT_OF}${LEAD}(?:fin\\s+(?:du|de)\\s+mois|fin\\s+de\\s+ce\\s+mois)`), (_m, t) => `${t.slice(0, 7)}-${two(lastDay(parts(t)[0], parts(t)[1]))}`],
  [word(`${NOT_OF}${LEAD}fin\\s+de\\s+(?:la\\s+)?semaine`), (_m, t) => addDays(t, (5 - weekday(t) + 7) % 7)],
  [word(`${NOT_OF}${LEAD}semaine\\s+prochaine`), (_m, t) => nextWeekday(t, 1)],
  [word(`${NOT_OF}${LEAD}mois\\s+prochain`), (_m, t) => addMonths(`${t.slice(0, 7)}-01`, 1)],
  [word(`${NOT_OF}${LEAD}(${DAYS.join('|')})(?:\\s+prochain)?`), (m, t) => nextWeekday(t, DAYS.indexOf(m[1]!))],
  // « le 12 » seul, en fin de phrase : ailleurs, c'est souvent autre chose (« le 12 rue… »).
  [
    word(`${NOT_OF}(?:(?:pour|avant)\\s+)?le\\s+(\\d{1,2}|1er)(?=\\s*(?:$|[#@!,]))`),
    (m, t) => {
      const [y, mo, d] = [...parts(t).slice(0, 2), parseInt(m[1]!, 10)] as [number, number, number];
      const now = isoOf(y, mo, d);
      return now && now >= t ? now : mo === 12 ? isoOf(y + 1, 1, d) : isoOf(y, mo + 1, d);
    },
  ],
];
/** Une durée, pas une heure : « à 14 h », « de 9 h à 10 h » restent dans le titre. */
const NOT_CLOCK = "(?<!(?:^|\\s)(?:a|de|des|vers|entre|et|jusqu['’]a)\\s+)";
const MINUTES_RULE = word(`${NOT_CLOCK}(?:pendant\\s+)?(?:(\\d{1,2})\\s*h(?:eures?)?\\s*([0-5]\\d)?|(\\d{1,3})\\s*(?:min(?:utes?)?|mn))`);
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
  const folded = sameLengthFold(text);
  const found: QuickPart[] = [];
  const unknown: string[] = [];
  const free = (start: number, end: number) => found.every((p) => end <= p.start || start >= p.end);
  const refused = new Set(ctx.refused ?? []);
  const take = (part: QuickPart): boolean => {
    if (!free(part.start, part.end) || refused.has(text.slice(part.start, part.end))) return false;
    found.push(part);
    return true;
  };

  mark('#', (at, raw) => {
    const rest = folded.slice(at + 1);
    const names = ctx.projects.flatMap((p) => [p.code ?? '', p.name].filter(Boolean).map((n) => ({ p, n: sameLengthFold(n) })));
    const hit = longest(names, rest, raw, (x) => x.n, (x) => x.p.id);
    if (hit) take({ kind: 'project', id: hit.value.p.id, name: hit.value.p.name, start: at, end: at + 1 + hit.length });
    return hit !== null;
  });
  mark('@', (at, raw) => {
    const names = ctx.people.map((name) => ({ name, n: sameLengthFold(name) }));
    const hit = longest(names, folded.slice(at + 1), raw, (x) => x.n, (x) => x.name);
    if (hit) take({ kind: 'person', name: hit.value.name, start: at, end: at + 1 + hit.length });
    return hit !== null;
  });
  for (const m of folded.matchAll(PRIORITY_RULE)) if (take({ kind: 'priority', start: m.index, end: m.index + m[0].length })) break;
  dates: for (const [rule, dateOf] of DATE_RULES) {
    for (const m of folded.matchAll(rule)) {
      const date = dateOf(m, ctx.today);
      if (date && take({ kind: 'date', date, start: m.index, end: m.index + m[0].length })) break dates;
    }
  }
  for (const m of folded.matchAll(MINUTES_RULE)) {
    const minutes = m[3] ? Number(m[3]) : Number(m[1]) * 60 + Number(m[2] ?? 0);
    if (minutes > 0 && minutes <= 24 * 60 && take({ kind: 'minutes', minutes, start: m.index, end: m.index + m[0].length })) break;
  }

  found.sort((a, b) => a.start - b.start);
  let title = '';
  let at = 0;
  for (const p of found) {
    title += `${text.slice(at, p.start)} `;
    at = p.end;
  }
  title = (title + text.slice(at)).replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '');
  return { title, parts: found, unknown };

  /** Premier « # » ou « @ » qui commence un mot ; un seul de chaque compte. */
  function mark(sign: string, read: (at: number, raw: string) => boolean): void {
    for (const m of text.matchAll(new RegExp(`(?<=^|\\s)${sign}([\\p{L}\\p{N}][\\p{L}\\p{N}_.'’-]*)`, 'gu'))) {
      if (refused.has(m[0])) continue;
      if (read(m.index, sameLengthFold(m[1]!))) return;
      unknown.push(m[0]);
    }
  }
}

/** Nom écrit en entier (le plus long gagne), sinon un début de mot qui ne désigne qu'une seule chose ; `null` : rien, ou plusieurs. */
function longest<T>(all: readonly T[], rest: string, raw: string, nameOf: (x: T) => string, keyOf: (x: T) => string): { value: T; length: number } | null {
  const whole = all.filter((x) => rest.startsWith(nameOf(x)) && !/[\p{L}\p{N}]/u.test(rest.charAt(nameOf(x).length))).sort((a, b) => nameOf(b).length - nameOf(a).length);
  if (whole[0]) return new Set(whole.filter((x) => nameOf(x).length === nameOf(whole[0]!).length).map(keyOf)).size === 1 ? { value: whole[0], length: nameOf(whole[0]).length } : null;
  const starts = all.filter((x) => nameOf(x).split(/[\s'’-]+/).some((w) => w.startsWith(raw)) || nameOf(x).startsWith(raw));
  return new Set(starts.map(keyOf)).size === 1 ? { value: starts[0]!, length: raw.length } : null;
}

/** « 45 min », « 1 h », « 2 h 30 ». */
export function minutesText(minutes: number): string {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${two(m)}`;
}

/** Durée saisie (« 45 », « 45 min », « 1h30 », « 1,5 h ») en minutes ; `null` : illisible. */
export function readMinutes(text: string): number | null {
  const t = text.trim().toLowerCase().replace(',', '.');
  const hm = /^(\d{1,2})\s*h(?:eures?)?\s*([0-5]?\d)?$/.exec(t);
  const dec = /^(\d{1,2}\.\d+)\s*h(?:eures?)?$/.exec(t);
  const min = /^(\d{1,4})\s*(?:min(?:utes?)?|mn)?$/.exec(t);
  const n = hm ? Number(hm[1]) * 60 + Number(hm[2] ?? 0) : dec ? Math.round(Number(dec[1]) * 60) : min ? Number(min[1]) : 0;
  return n > 0 && n <= 24 * 60 ? n : null;
}
