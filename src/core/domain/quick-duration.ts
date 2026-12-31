/**
 * Durées écrites dans l'ajout rapide (D-563) : « 30 min », « 1h30 », « une demi-heure ». Une heure de la journée (« 14h », « de 9h à 10h »),
 * un délai (« dans 2h ») ou la durée d'autre chose (« 2h de formation », « 5 min avant la réunion ») ne sont pas la durée de la tâche.
 */
import type { DateSpan } from './quick-date';
import { clockAt, countOf, firstOf, follows, gluedAfter, gluedBefore, isNumber, phrase, type Phrase, type Word } from './quick-words';

export interface DurationSpan {
  from: number;
  to: number;
  /** `null` : une heure ou la durée d'autre chose. */
  minutes: number | null;
}

/** À partir de six heures, « 7h » ou « 14h30 » est plus sûrement une heure de la journée, et « en 24h » un délai ; « pendant 7h » est une durée. */
const CLOCK_FROM = 6 * 60;
/** « 1h à 14h » : une heure, à quatorze heures. « 2h à 4h » : une plage. */
const DAY_STARTS = 8;
const DAY = 24 * 60;
const LEADS = ['pendant|durant|en|duree environ?', 'environ'].map(phrase);
const TAILS = ['environ', 'max|maxi|maximum'].map(phrase);
const HOURS = phrase('h|heure|heures');
const MINUTES = phrase('min|mn|minute|minutes');
const UNITS = /^(?:h|heures?|min|mn|minutes?)$/;
const FRACTIONS: [read: Phrase, minutes: number][] = [[phrase('une? demi|demie heure'), 30], [phrase('un? quart d heure'), 15], [phrase('trois quarts d heure'), 45]];
const NOT_AFTER = new Set('a au aux de des du d l la les vers entre et ou avant apres pour dans sous ici chaque tous toutes toute sur par moins plus que premiere derniere cette quarante cinquante soixante vingt trente cent mille fois x'.split(' '));
const NOT_BEFORE = /^(?:avant|apres|de|du|des|d|plus|moins|par|trop|chaque|et|ou)$/;
/** « 2 h 30 pour relire » se lit deux heures trente ; « 2 h 30 pages », non. */
export const AFTER_MINUTES = /^(?:a|avec|chez|pour|sur|en|dans|le|la|les|l)$/;
/** « prévoir 2h », « trouver une heure » : la durée est l'objet du travail. */
export const TAKES_TIME = /^(?:prevoir|bloquer|reserver|compter|attendre|passer|prendre|gagner|perdre|consacrer|ajouter|trouver|laisser|demander|proposer|choisir|rattraper)$/;

/** Minutes lues à cette place : `[place d'après, minutes, heures seules]`. */
export function lengthAt(words: readonly Word[], at: number, announced: boolean, starts: ReadonlySet<number>): [to: number, minutes: number, inHours: boolean] | null {
  for (const [read, minutes] of FRACTIONS) {
    const to = read(words, at);
    if (to > at) return [to, minutes, false];
  }
  const [a, b, c] = [words[at], words[at + 1], words[at + 2]];
  if (isNumber(a) && b && isNumber(b) && /^[.,]$/.test(b.gap) && follows(c) && HOURS(words, at + 2) > 0) {
    // « 1,30 h » : une heure trente, ou 78 minutes ?
    const sure = b.t.length === 1 || /^(?:25|50|75)$/.test(b.t);
    return [at + 3, sure ? Math.round(Number(`${a.t}.${b.t}`) * 60) : 0, false];
  }
  const n = countOf(a);
  if (n === null || !follows(b)) return null;
  if (MINUTES(words, at + 1) > 0) return a!.t === 'une' ? null : [at + 2, n, false];
  if (HOURS(words, at + 1) < 0 || (isNumber(a, 3) && a.t.length > 2)) return null;
  if (follows(c) && isNumber(c) && c.t.length === 2 && Number(c.t) < 60) {
    const next = follows(words[at + 3]) ? words[at + 3]!.t : '';
    if (/^(?:min|mn|minutes?)$/.test(next)) return [at + 4, n * 60 + Number(c.t), true];
    const sure = c.gap === '' || next === '' || starts.has(at + 3) || AFTER_MINUTES.test(next);
    return [at + 3, sure ? n * 60 + Number(c.t) : 0, true];
  }
  if (follows(c) && c.t === 'et' && /^demie?$/.test(words[at + 3]?.t ?? '')) return [at + 4, n * 60 + 30, true];
  if (follows(c) && c.t === 'et' && words[at + 3]?.t === 'quart') return [at + 4, n * 60 + 15, true];
  // « une heure » seule : « trouver une heure », « à toute heure »… il faut « pendant ».
  return a!.t === 'une' && !announced ? null : [at + 2, n * 60, true];
}

export function readDurations(words: readonly Word[], dates: readonly DateSpan[]): DurationSpan[] {
  const starts = new Set(dates.map((d) => d.from));
  const taken = new Set(dates.flatMap((d) => Array.from({ length: d.to - d.from }, (_, i) => d.from + i)));
  const out: DurationSpan[] = [];
  for (let from = 0; from < words.length; ) {
    const lead = firstOf(LEADS, words, from);
    const at = lead > from && follows(words[lead]) ? lead : from;
    const read = taken.has(from) ? null : lengthAt(words, at, at > from, starts);
    if (!read) {
      from++;
      continue;
    }
    const [end, minutes, inHours] = read;
    const tail = follows(words[end]) ? firstOf(TAILS, words, end) : -1;
    const to = tail > 0 ? tail : end;
    const before = follows(words[from]) ? words[from - 1] : undefined;
    const after = follows(words[to]) ? words[to] : undefined;
    /** Un nombre seul juste avant : « 1 250 min », « 5 10 min ». Celui d'une date ou d'une heure déjà lue ne compte pas. */
    const looseNumber = isNumber(before, 9) && !taken.has(from - 1) && out[out.length - 1]?.to !== from;
    const ofBefore = before !== undefined && (NOT_AFTER.has(before.t) || TAKES_TIME.test(before.t) || looseNumber);
    // « 5 min à 10 min », « 1 h 90 » ; « 30 min à 14h » et « 30 min 14h » disent l'heure du rendez-vous.
    const meeting = clockAt(words, to) && !(Number(words[to + 1]!.t) < DAY_STARTS);
    const ofAfter = after !== undefined && !starts.has(to) && (NOT_BEFORE.test(after.t) || (!meeting && (isNumber(after, 9) || (after.t === 'a' && isNumber(words[to + 1], 3)))));
    // « demain après-midi 2h » : quatorze heures, ou deux heures de travail ?
    const isClock = inHours && (at === from || words[from]!.t === 'en') && (minutes >= CLOCK_FROM || (before !== undefined && /^(?:midi|soir|aprem)$/.test(before.t)));
    const range = (from > 0 && /[-‐‑–—/]\s*$/.test(words[from]!.gap) && (isNumber(words[from - 1], 9) || UNITS.test(words[from - 1]!.t))) || (to < words.length && /^\s*[-‐‑–—/]/.test(words[to]!.gap) && isNumber(words[to]));
    const doubt = words[from]!.quoted || gluedBefore(words, from) || gluedAfter(words, to) || ofBefore || ofAfter || isClock || range;
    out.push({ from, to, minutes: doubt || minutes <= 0 || minutes > DAY ? null : minutes });
    from = to;
  }
  return out;
}
