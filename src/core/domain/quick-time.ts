/**
 * Heures de la journée écrites dans l'ajout rapide (D-1391) : « à 14 h », « 14h30 », « de 14 h à 15 h 30 », « dans une heure ». Même prudence que
 * pour les dates (D-563) : l'heure d'autre chose (« la réunion de 14h », « avant 18h », « entre 9h et 10h »), une durée (« 3 h ») ou un numéro
 * (« ticket 14 ») restent dans le titre. « à 3 h » a deux sens : rien n'en est pris, et l'écran le dit.
 */
import type { DateSpan } from './quick-date';
import { changesAt, isPlanned, movesAt, refusalAt } from './quick-date';
import { AFTER_MINUTES, lengthAt, TAKES_TIME, type DurationSpan } from './quick-duration';
import { clockAt, firstOf, follows, gluedAfter, gluedBefore, isNumber, phrase, spelledAt, type Word } from './quick-words';

/** Une tournure d'heure, du mot `from` au mot `to` exclu. */
export interface TimeSpan {
  from: number;
  to: number;
  /** Minute de la journée ; `null` : reconnue, mais pas comme l'heure de la tâche. */
  at: number | null;
  /** Durée d'une plage : « de 14 h à 15 h 30 ». */
  minutes: number | null;
  /** « dans une heure » : minutes à compter de maintenant. */
  delay: number | null;
  /** « à 3 h » : du matin, ou de l'après-midi ? */
  unsure: boolean;
}

/** Avant six heures, « à 3 h » se dit aussi pour l'après-midi, et « 3 h » est une durée. */
const DAY_FROM = 6 * 60;
/** « 1h à 14h » : une heure de travail, à quatorze heures. « 2h à 4h » : une plage dont on ne sait pas le moment. */
const MEETING_FROM = 8 * 60;
const NOON = 12 * 60;
/** « de 22 h à minuit ». Seul, « à minuit » ne dit pas de quel jour : rien n'en est pris. */
const MIDNIGHT = 24 * 60;
/** « dans 48h » donne un délai, pas l'heure d'un rendez-vous. */
const DELAY_MAX = 24 * 60;

const HOURS = phrase('h|heure|heures');
const MINUTE = /^(?:min|mn|minutes?)$/;
const DASH = /^\s*[-‐‑–—]\s*$/;
const QUARTER = phrase('le|un? quart');
const SHARP = phrase('pile|precise|precises|tapante|tapantes');
const OF_MORNING = phrase('du matin');
const OF_AFTERNOON = phrase('de l apres midi');
const OF_EVENING = phrase('du soir');

/** Devant une heure seule, ces mots en font une limite, une durée ou l'heure d'autre chose. */
const NOT_AFTER = new Set('a au aux de des du d l la les le vers entre et ou avant apres pour dans sous ici chaque tous toutes toute sur par moins plus depuis en pendant durant environ jusque premiere derniere cette x fois'.split(' '));
/** « jusqu'à 14h », « d'ici à 14h ». */
const NOT_BEFORE_AT = /^(?:jusqu|jusque|ici)$/;
/** « à 18h au plus tard », « au plus tard à 18h » : une limite. */
const LIMITS = ['au plus tard|tot', 'dernier delai'].map(phrase);
/** « 14h de formation », « 8h par jour », « 9h max ». */
const NOT_BEFORE = /^(?:de|du|des|d|par|max|maxi|maximum|environ|chacun|chacune|moins|plus)$/;
const LISTS = /^(?:et|ou|puis)$/;

type Moment = 'matin' | 'aprem' | 'soir';
interface Clock {
  to: number;
  at: number;
  /** « du matin », « du soir » : le moment est dit. */
  said: boolean;
}

/** Le moment du jour déjà dit par une date : « demain matin », « ce soir ». */
function momentOf(words: readonly Word[], date: DateSpan | undefined): Moment | null {
  const last = date && words[date.to - 1]!.t;
  if (last === 'soir' || last === 'soiree') return 'soir';
  if (last === 'matin' || last === 'matinee') return 'matin';
  return last === 'aprem' || (last === 'midi' && words[date!.to - 2]?.t === 'apres') ? 'aprem' : null;
}
/** Minute de la journée une fois le moment dit ; `null` : les deux se contredisent (« 14h du matin »). */
function atMoment(at: number, moment: Moment): number | null {
  if (moment === 'matin') return at < NOON ? at : null;
  if (at >= NOON) return at;
  const from = moment === 'soir' ? 5 * 60 : 60;
  const to = moment === 'soir' ? NOON : 7 * 60;
  return at >= from && at < to ? at + NOON : null;
}

/** Minutes dites après une heure : « 30 », « trente », « et demie », « moins le quart ». `null` : aucune ; `'doubt'` : des minutes, ou autre chose. */
function minutesAfter(words: readonly Word[], at: number, hour: { spoken: boolean; named: boolean; short: boolean }, starts: ReadonlySet<number>): [to: number, minutes: number] | 'doubt' | null {
  const c = words[at];
  // « 14h-15h » : le second nombre finit la plage, ce ne sont pas des minutes.
  if (!follows(c) || !/^\s*$/.test(c.gap) || starts.has(at)) return null;
  const wordAt = (i: number): string => (follows(words[i]) ? words[i].t : '');
  if (c.t === 'et') return /^(?:demie?|quart)$/.test(wordAt(at + 1)) ? [at + 2, wordAt(at + 1) === 'quart' ? 15 : 30] : null;
  if (c.t === 'moins') return QUARTER(words, at + 1) > 0 ? [QUARTER(words, at + 1), -15] : 'doubt';
  const isDigits = isNumber(c, 9);
  if (isDigits && !hour.named) {
    // « 14 h 30 min » est une durée ; « 8 h 30 pages », un compte.
    if (c.t.length !== 2 || Number(c.t) > 59 || MINUTE.test(wordAt(at + 1))) return 'doubt';
    if (!hour.spoken && c.gap !== '' && /[sx]$/.test(wordAt(at + 1)) && !AFTER_MINUTES.test(wordAt(at + 1))) return 'doubt';
    return [at + 1, Number(c.t)];
  }
  const read = isDigits ? ([at + 1, Number(c.t)] as const) : spelledAt(words, at);
  if (!read) return c.t === 'zero' ? 'doubt' : null;
  const [to, n] = read;
  const after = wordAt(to);
  // « à midi 30 min », « à quatorze heures deux heures » : la durée suit l'heure.
  if (after !== '' && (MINUTE.test(after) || HOURS(words, to) > 0)) return null;
  const isSure = after === '' || starts.has(to) || AFTER_MINUTES.test(after) || firstOf([SHARP, OF_MORNING, OF_AFTERNOON, OF_EVENING, ...LIMITS], words, to) > 0 || lengthAt(words, to, false, starts) !== null;
  if (isSure) return n < 60 && (!isDigits || c.t.length === 2) ? [to, n] : 'doubt';
  // « à midi trente personnes » : des minutes, ou un compte ? « à midi 4 personnes » : un compte.
  return !hour.short && (n % 5 === 0 || n > 20) ? 'doubt' : null;
}

/** L'heure écrite à cette place ; `spoken` : « quatorze heures » aussi. `starts` : mots où commence une date, qui ne sont pas des minutes. */
function clock(words: readonly Word[], i: number, spoken: boolean, starts: ReadonlySet<number>): Clock | null {
  const w = words[i];
  if (!w) return null;
  const named = !spoken ? undefined : w.t === 'midi' ? NOON : w.t === 'minuit' ? MIDNIGHT : undefined;
  let at = named;
  let to = i + 1;
  if (at === undefined) {
    const read = isNumber(w) ? ([to, Number(w.t)] as const) : spoken && !/^une?$/.test(w.t) ? spelledAt(words, i) : null;
    if (!read || read[1] > 23) return null;
    const next = words[read[0]];
    if (isNumber(w) && next?.gap === ':' && isNumber(next) && next.t.length === 2 && Number(next.t) < 60) return words[i + 2]?.gap === ':' ? null : { to: i + 2, at: read[1] * 60 + Number(next.t), said: false };
    if (!follows(next) || HOURS(words, read[0]) < 0) return null;
    at = read[1] * 60;
    to = read[0] + 1;
  }
  const more = minutesAfter(words, to, { spoken, named: named !== undefined, short: words[to - 1]!.t === 'h' }, starts);
  if (more === 'doubt' || (more && at + more[1] < 0)) return null;
  if (more) [to, at] = [more[0], at + more[1]];
  if (follows(words[to]) && SHARP(words, to) > 0) to = SHARP(words, to);
  if (named !== undefined) return { to, at, said: true };
  if (follows(words[to]))
    for (const [read, moment] of [[OF_MORNING, 'matin'], [OF_AFTERNOON, 'aprem'], [OF_EVENING, 'soir']] as const) {
      const end = read(words, to);
      if (end < 0) continue;
      const told = atMoment(at, moment);
      return told === null ? null : { to: end, at: told, said: true };
    }
  return { to, at, said: false };
}

export function readTimes(words: readonly Word[], text: string, dates: readonly DateSpan[], durations: readonly DurationSpan[]): TimeSpan[] {
  const starts = new Set(dates.map((d) => d.from));
  const taken = new Map([...dates, ...durations.filter((d) => d.minutes !== null)].flatMap((d) => Array.from({ length: d.to - d.from }, (_, i) => [d.from + i, d.to] as const)));
  const refusal = refusalAt(words);
  const move = movesAt(words);
  const change = changesAt(words);
  const out: TimeSpan[] = [];

  /** Rend la tournure lue à cette place ; `null` : aucune. */
  const read = (from: number): TimeSpan | null => {
    const lead = words[from]!.t;
    const leads = (lead === 'a' || lead === 'de') && follows(words[from + 1]);
    const core = leads ? from + 1 : from;
    const none = (to: number, unsure = false): TimeSpan => ({ from, to, at: null, minutes: null, delay: null, unsure });
    const before = follows(words[from]) ? words[from - 1] : undefined;
    const previous = dates.find((d) => d.to === from && /^[\s,]*$/.test(words[from]!.gap));
    const nextDate = (to: number) => (follows(words[to]) ? dates.find((d) => d.from === to) : undefined);
    /** L'heure est celle d'autre chose, quelle que soit sa tournure. */
    const other = (to: number): boolean => {
      const after = follows(words[to]) ? words[to] : undefined;
      return (
        words[from]!.quoted || gluedBefore(words, from) || gluedAfter(words, to) || (before !== undefined && (isPlanned(before, text) || NOT_BEFORE_AT.test(before.t) || (/^(?:tard|tot)$/.test(before.t) && words[from - 2]?.t === 'plus'))) ||
        (previous !== undefined && previous.date === null) || nextDate(to)?.date === null ||
        (after !== undefined && (NOT_BEFORE.test(after.t) || firstOf(LIMITS, words, to) > 0 || (LISTS.test(after.t) && clockAt(words, to + 1)) || (after.t === 'sur' && isNumber(words[to + 1])))) ||
        (move >= 0 && move < from) || (refusal >= 0 && refusal < from)
      );
    };

    if (lead === 'dans' && follows(words[from + 1])) {
      const length = lengthAt(words, from + 1, true, starts);
      if (!length) return null;
      const [to, minutes] = length;
      return other(to) || minutes < 1 || minutes > DELAY_MAX ? none(to) : { ...none(to), delay: minutes };
    }

    let first = clock(words, core, leads, starts);
    // « de 9 à 10h » : la première heure n'est qu'un nombre.
    if (!first && lead === 'de' && isNumber(words[core]) && Number(words[core].t) < 24 && follows(words[core + 1]) && words[core + 1]!.t === 'a' && clock(words, core + 2, true, starts)) first = { to: core + 1, at: Number(words[core].t) * 60, said: false };
    if (!first) return null;

    const link = words[first.to];
    const second = !link ? null : DASH.test(link.gap) ? clock(words, first.to, false, starts) : !follows(link) ? null : link.t === 'a' ? clock(words, first.to + 1, true, starts) : link.t === 'jusqu' && words[first.to + 1]?.t === 'a' ? clock(words, first.to + 2, true, starts) : null;
    if (second && lead !== 'a') {
      if (!leads && first.at < DAY_FROM && !first.said && !DASH.test(link!.gap) && second.at >= MEETING_FROM) return null;
      const moment = momentOf(words, previous) ?? momentOf(words, nextDate(second.to));
      const [start, end] = [first, second].map((c) => (c.said || !moment ? c.at : atMoment(c.at, moment)));
      const sure = first.said || moment !== null || first.at >= DAY_FROM;
      const attached = !leads && before !== undefined && (NOT_AFTER.has(before.t) || TAKES_TIME.test(before.t));
      // « Passer le train de 14 h à 16 h » : l'ancienne heure et la nouvelle.
      const isChange = lead === 'de' && change >= 0 && change < from;
      return !sure || start === null || end === null || end! <= start! || end! > MIDNIGHT || attached || isChange || other(second.to) ? none(second.to) : { ...none(second.to), at: start!, minutes: end! - start! };
    }

    // « la réunion de 14h » : l'heure de la réunion.
    if (lead === 'de' && leads) return none(first.to);
    // « 10h à midi trente personnes » : la fin de la plage est douteuse, le début aussi.
    if (other(first.to) || (follows(link) && link.t === 'a' && !second && clockAt(words, first.to))) return none(first.to);
    if (!leads && first.at < DAY_FROM) return null;
    // « le 12 14h » : ce nombre est celui de la date ; « 1 250 14h », on ne sait pas.
    if (!leads && before !== undefined && (NOT_AFTER.has(before.t) || TAKES_TIME.test(before.t) || (isNumber(before, 9) && !taken.has(from - 1)))) return none(first.to);
    if (first.said) return { ...none(first.to), at: first.at < MIDNIGHT ? first.at : null };
    const moment = momentOf(words, previous) ?? momentOf(words, nextDate(first.to));
    if (moment) return { ...none(first.to), at: atMoment(first.at, moment) };
    // « 0 h 30 » ne se dit que de la nuit.
    if (first.at >= DAY_FROM || first.at < 60) return { ...none(first.to), at: first.at };
    return none(first.to, true);
  };

  for (let i = 0; i < words.length; ) {
    const end = taken.get(i);
    const span = end === undefined ? read(i) : null;
    if (span) out.push(span);
    i = end ?? span?.to ?? i + 1;
  }
  return out;
}
