/**
 * Dates écrites en français dans l'ajout rapide (D-563). Une date fausse est pire qu'une date non reconnue : ce qui a deux sens (une plage,
 * « compte rendu de lundi », « lundi 5 » quand le 5 est un mardi) est repéré et rendu sans date, pour que rien n'en soit lu de travers.
 */
import { addDays, dayNumber, isIsoDate } from './dates';
import { likely, writtenDate } from './typed-date';
import { clockAt, countOf, endsAt, firstOf, follows, gluedAfter, gluedBefore, isNumber, phrase, spaced, type Phrase, type Word } from './quick-words';

type Kind = 'near' | 'weekday' | 'calendar' | 'period' | 'delay';
/** Une tournure de date, du mot `from` au mot `to` exclu. */
export interface DateSpan {
  from: number;
  to: number;
  /** `null` : reconnue comme une date, mais pas comme une échéance sûre. */
  date: string | null;
}
interface Read {
  to: number;
  date: string | null;
  kind: Kind;
  /** « dans la journée » : aujourd'hui, sauf si la phrase nomme un autre jour. */
  weak?: boolean;
}
interface Span extends DateSpan, Omit<Read, 'to' | 'date'> {
  /** Premier mot après « pour », « avant », « le »… */
  core: number;
  /** « pour », « avant », « d'ici » : l'échéance est annoncée. */
  announced: boolean;
  /** La date écrite, même quand elle n'est pas l'échéance. */
  said: string | null;
}

const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const SHORT_MONTHS: Record<string, number> = { janv: 1, fev: 2, fevr: 2, avr: 4, juil: 7, sept: 9, oct: 10, nov: 11, dec: 12 };
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

const two = (n: number) => String(n).padStart(2, '0');
const isoOf = (y: number, m: number, d: number): string | null => {
  const iso = `${y}-${two(m)}-${two(d)}`;
  return isIsoDate(iso) ? iso : null;
};
const partsOf = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Rang dans la semaine, qui commence le lundi. */
const rank = (day: number) => (day + 6) % 7;

/** Même jour, `n` mois plus tard, ramené à la fin d'un mois plus court. */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = partsOf(iso);
  const at = y * 12 + (m - 1) + n;
  const [ny, nm] = [Math.floor(at / 12), (at % 12) + 1];
  return `${ny}-${two(nm)}-${two(Math.min(d, lastDay(ny, nm)))}`;
}
const endOfMonth = (iso: string): string => `${iso.slice(0, 7)}-${two(lastDay(partsOf(iso)[0], partsOf(iso)[1]))}`;
/** Prochain jour de la semaine, jamais aujourd'hui. */
const nextWeekday = (today: string, day: number) => addDays(today, (day - weekday(today) + 7) % 7 || 7);
/** « le 12 » : ce mois-ci, ou le mois suivant si le jour est passé ou n'existe pas. */
function nextMonthly(today: string, day: number): string | null {
  const [y, m] = partsOf(today);
  const now = isoOf(y, m, day);
  return now && now >= today ? now : m === 12 ? isoOf(y + 1, 1, day) : isoOf(y, m + 1, day);
}
/** Passé depuis moins de trois mois, un jour sans année est plus sûrement un souvenir qu'un rendez-vous de l'an prochain. */
const JUST_PASSED = 92;
/** « 12 janvier » sans année : le prochain. */
function nextYearly(today: string, month: number, dayIn: (year: number) => number): string | null {
  const [y] = partsOf(today);
  const year = `${two(month)}-${two(dayIn(y))}` >= today.slice(5) ? y : y + 1;
  const last = `${year - 1}-${two(month)}-${two(Math.min(dayIn(year - 1), lastDay(year - 1, month)))}`;
  return dayNumber(today) - dayNumber(last) <= JUST_PASSED ? null : isoOf(year, month, dayIn(year));
}

/** Annoncent l'échéance et partent avec elle. */
const LIMITS = ['d ici a|au?', 'avant', 'au plus tard', 'pas plus tard que'].map(phrase);
const FOR = phrase('pour');
const TAILS = ['au plus tard', 'dernier delai', 'max|maxi|maximum'].map(phrase);
/** Moment d'un jour déjà nommé : « demain matin », « lundi en fin de journée ». */
const MOMENTS = ['au? matin|soir', 'midi|aprem', 'apres midi', 'dans|en la? matinee|journee|soiree', 'dans|en l? apres midi', 'en? debut|milieu|fin de la? matinee|journee|soiree', 'en? debut|milieu|fin d|de l? apres midi'].map(phrase);
const AFTERWARDS = [...MOMENTS, ...TAILS];

const NEAR: [read: Phrase, days: number][] = [[phrase('apres demain'), 2], [phrase('demain'), 1], [phrase('aujourd hui'), 0], [phrase('aujourdhui'), 0]];
const THIS = [phrase('ce matin|midi|soir'), phrase('cet|cette apres midi'), phrase('cet|cette aprem')];
const DURING = [phrase('dans la journee|matinee|soiree'), phrase('dans l apres midi'), phrase('en? fin de journee|matinee'), phrase('en? fin d apres midi'), phrase('a la fin de la journee|matinee')];
const IN_WEEKS = phrase('en huit|quinze|8|15');
const NEXT = phrase('prochain');
const NEXT_WEEK = phrase('semaine prochaine');
const OF_NEXT_WEEK = phrase('de? la? semaine prochaine');
const NEXT_MONTH = phrase('mois prochain');
const END_OF_WEEK = phrase('fin de la|cette? semaine');
const END_OF_MONTH = phrase('fin de|du ce? mois ci?');
const START_OF_NEXT_MONTH = phrase('debut du mois prochain');
const START_OF_NEXT_WEEK = phrase('debut de la? semaine prochaine');
const END_OF_YEAR = phrase('fin d|de l|cette? annee');
const WITHIN = phrase('dans|sous');
const UNIT = phrase('jour|jours|semaine|semaines|mois');
const TIME_UNIT = /^(?:h|heures?|min|mn|minutes?)$/;

/** Devant une date, ces mots la rattachent à autre chose : « la réunion de lundi », « vers le 12 », « les 4 et 5 », « jusque lundi ». */
const NOT_AFTER = new Set('de du des d l chaque tous toutes les un une vers apres depuis jusque a au aux en sur par sauf hors sans entre selon comme que qu quel tot'.split(' '));
/** « le premier lundi de janvier », « l'autre mardi ». */
const ORDINAL = /^(?:premier|deuxieme|second|troisieme|quatrieme|dernier|autre|meme)$/;
/** « lundi au plus tôt » dit quand commencer, pas quand finir. */
const EARLIEST = phrase('au plus tot');
const PAST = /^(?:dernier|derniere|passe|passee|precedent|precedente|suivant|suivante)$/;
/** « lundi 8 à… », « lundi 8 avec… » : le nombre est bien le jour. « lundi 8 cartons » non. */
const AFTER_DAY = /^(?:a|au|aux|pour|avec|chez|dans|en|sur|par)$/;
/** Entre deux dates : une plage ou une liste. */
const LINKS = new Set(['et', 'ou', 'puis', 'soit', 'ni', 'a', 'au', 'jusqu', 'jusque']);
/** « Reporter la réunion lundi » : le jour du report, ou la nouvelle date ? */
const MOVES = /^(?:report|decal|repouss|deplac)(?:er|ez|e|ons)$/;
/** « Passer la réunion à 16 h », « changer l'heure » : le moment est ce qu'on change. « Passer à la pharmacie à 16 h » est une tâche à 16 h. */
const CHANGES = ['pass|chang|modifi'.split('|').flatMap((v) => ['er', 'ez', 'e', 'ons', 'eons'].map((end) => v + end)).join('|'), 'mettre|mettez|mets|mettons a jour'].map(phrase);
const ITS = phrase('le|la|les|l|mon|ma|mes|notre|nos|votre|vos|son|sa|ses|leur|leurs|ce|cette|ces|un|une?');
const SET_TIME = /^(?:heures?|horaires?|creneaux?|dates?|reunions?|rdv|rendez|points?|seances?|visios?|comites?|ateliers?)$/;
/** Place du verbe qui change quelque chose, quel que soit son objet ; -1 : aucun. */
export const changesAt = (words: readonly Word[]): number => words.findIndex((_, i) => firstOf(CHANGES, words, i) > 0);
/** « Modifier les horaires du site demain », « passer un rendez-vous chez le dentiste lundi » : le jour est celui de la tâche. */
const COMPLEMENT = /^(?:de|du|des|d|chez|avec|dans)$/;
const UPDATES = phrase('mettre|mettez|mets|mettons a jour');
/** Place du verbe qui déplace un moment ; -1 : aucun. Ce qui suit est le nouveau moment, pas celui de la tâche. `day` : le moment qui suit est un jour. */
export const movesAt = (words: readonly Word[], day = false): number =>
  words.findIndex((w, i) => {
    if (MOVES.test(w.t)) return true;
    const to = firstOf(CHANGES, words, i);
    const object = to < 0 || !follows(words[to]) ? to : ITS(words, to);
    if (to < 0 || !follows(words[object]) || !SET_TIME.test(words[object].t)) return false;
    // « rendez-vous » s'écrit en deux mots.
    const after = words[object + (/^rendez$/.test(words[object].t) && words[object + 1]?.t === 'vous' ? 2 : 1)];
    return !day || (UPDATES(words, i) < 0 && !(follows(after) && COMPLEMENT.test(after.t)));
  });
/** « Préparer la semaine prochaine » : la semaine est l'objet du travail, pas son échéance. « 30 jours fin de mois » est un délai de paiement. */
const PREPARES = /^(?:(?:prepar|organis|planifi|anticip)(?:er|ez|e|ons)|prevoir|prevoyez)$/;
/** « la réunion prévue lundi », « le devis signé le 12 » : la date est celle de la réunion ou du devis. Les accents comptent (« livre », « livré »). */
const PLANNED = /^(?:prévu|fixé|programmé|planifié|calé|reporté|décalé|repoussé)e?s?$/;
const DONE = /^(?:envoyé|reçu|signé|daté|émis|paru|publié|transmis|déposé|validé|livré|commandé|payé|tenu|né)e?s?$/;
const NEGATIVE = /^(?:pas|rien|jamais|aucun|aucune)$/;
const FORGET = /^(?:oubli|manqu|tard|hesit)/;
/** Place du mot qui refuse (« ne pas livrer », « rien ») ; -1 : aucun. « ne pas oublier » n'en est pas un. */
export const refusalAt = (words: readonly Word[]): number => words.findIndex((w, i) => NEGATIVE.test(w.t) && ![words[i - 1], words[i + 1]].some((x) => x && FORGET.test(x.t)));
const rawOf = (w: Word, text: string): string => text.slice(w.start, w.end).normalize('NFC').toLocaleLowerCase('fr');
/** « prévue », « fixé » : ce qui suit est le moment de la chose, pas celui de la tâche. */
export const isPlanned = (w: Word, text: string): boolean => PLANNED.test(rawOf(w, text));

function readerOf(words: readonly Word[], text: string, today: string) {
  const weekStart = nextWeekday(today, 1);
  const monthAt = (at: number, named: boolean): number => {
    const w = words[at];
    if (!w) return 0;
    // « Acheter 3 Mars » : la majuscule, sans « le », laisse un doute.
    if (w.t === 'mars' && !named && text.slice(w.start, w.end) === 'Mars') return 0;
    return MONTHS.indexOf(w.t) + 1 || (named ? (SHORT_MONTHS[w.t] ?? 0) : 0);
  };
  /** Année écrite après un mois : `[place d'après, année]`. */
  const yearAt = (at: number): [number, number | null] => (isNumber(words[at], 4) && words[at].t.length === 4 && spaced(words[at]) ? [at + 1, Number(words[at].t)] : [at, null]);
  /** « 12 », « 1er », « premier » : `[place d'après, jour]`. */
  const dayAt = (at: number): [number, number] | null => {
    const w = words[at];
    if (w?.t === 'premier') return [at + 1, 1];
    if (!isNumber(w)) return null;
    return w.t === '1' && follows(words[at + 1]) && words[at + 1]!.t === 'er' ? [at + 2, 1] : [at + 1, Number(w.t)];
  };

  /** « 12/01 », « 12/01/2027 », « 12 janvier 2027 ». `named` : « le », « pour » ou un jour de la semaine le précède. */
  const calendar = (at: number, named: boolean): Read | null => {
    const [a, b, c] = [words[at], words[at + 1], words[at + 2]];
    // « 15.01.2027 », « pour le 2027-01-15 ». Sans « le » ou « pour », « 1.2.2027 » ou « facture 2026-12-30 » peut être un numéro.
    if (isNumber(a, 4) && isNumber(b, 4) && isNumber(c, 4) && /^[-/.]$/.test(b.gap) && c.gap === b.gap && (b.gap !== '/' || a.t.length === 4)) {
      // « le 15.1.27 », « lundi 15.1.27 ». Sans cela, l'année en deux chiffres fait un numéro : « la 15.1.27 », « version 15.1.27 ».
      const said = follows(a) && isNumber(a) && isNumber(b) && c.t.length === 2 && ['le', ...DAYS].includes(words[at - 1]?.t ?? '');
      const written = said || likely(a.t) || likely(c.t) ? writtenDate(text.slice(a.start, c.end)) : null;
      const sure = named || (a.t.length === 2 && b.t.length === 2);
      if (written !== null) return { to: at + 3, date: sure ? written : null, kind: 'calendar' };
    }
    if (isNumber(a) && b?.gap === '/' && /^[0-9]/.test(b.t)) {
      let to = at + 2;
      while (words[to]?.gap === '/') to++;
      const [d, m] = [Number(a.t), Number(b.t)];
      const next = words[to];
      if (follows(next) && (/^(?:de|du|des|d)$/.test(next.t) ? !clockAt(words, to) : MONTHS.includes(next.t))) return { to, date: null, kind: 'calendar' };
      if (to === at + 3) return { to, date: isNumber(c, 4) && c.t.length % 2 === 0 ? writtenDate(text.slice(a.start, c.end)) : null, kind: 'calendar' };
      // Sans « le », « 2/3 » ou « 10/12 » peut être une part ou un numéro.
      const sure = named || (b.t.length === 2 && (d > m || a.t.startsWith('0') || b.t.startsWith('0')));
      return { to, date: to === at + 2 && sure && isNumber(b) && m >= 1 && m <= 12 ? nextYearly(today, m, () => d) : null, kind: 'calendar' };
    }
    const day = dayAt(at);
    const month = day && follows(words[day[0]]) ? monthAt(day[0], named) : 0;
    if (!day || month === 0) return null;
    const [to, year] = yearAt(day[0] + 1);
    return { to, date: year === null ? nextYearly(today, month, () => day[1]) : isoOf(year, month, day[1]), kind: 'calendar' };
  };

  /** Rien n'en change le sens après : fin, ponctuation, heure, « matin », « au plus tard ». */
  const stands = (at: number) => endsAt(words, at) || clockAt(words, at) || firstOf(AFTERWARDS, words, at) > 0;
  /** « en huit » : sept jours de plus ; « en quinze » : quatorze. */
  const daysIn = (end: number) => (/^(?:huit|8)$/.test(words[end - 1]!.t) ? 7 : 14);

  const near = (at: number): Read | null => {
    const now = firstOf(THIS, words, at);
    if (now > at) return { to: now, date: today, kind: 'near' };
    const during = firstOf(DURING, words, at);
    if (during > at) return { to: during, date: endsAt(words, during) || clockAt(words, during) ? today : null, kind: 'near', weak: true };
    for (const [read, days] of NEAR) {
      const to = read(words, at);
      if (to < 0) continue;
      const weeks = IN_WEEKS(words, to);
      if (days < 2 && weeks > to && endsAt(words, weeks)) return { to: weeks, date: addDays(today, days + daysIn(weeks)), kind: 'near' };
      return { to, date: addDays(today, days), kind: 'near' };
    }
    return null;
  };

  const dayOfWeek = (at: number, article: string, announced: boolean): Read | null => {
    const day = DAYS.indexOf(words[at]?.t ?? '');
    if (day < 0) return null;
    const next = nextWeekday(today, day);
    const same = weekday(today) === day;
    const read = (to: number, date: string | null): Read => ({ to, date, kind: 'weekday' });
    const weeks = IN_WEEKS(words, at + 1);
    if (weeks > 0 && follows(words[at + 1])) {
      if (endsAt(words, weeks) || clockAt(words, weeks)) return read(weeks, same ? null : addDays(next, daysIn(weeks)));
      if (!isNumber(words[weeks - 1])) return read(weeks, null);
    }
    // « vendredi prochain » (D-1391) : toujours celui de la semaine suivante, quel que soit le jour où on le dit.
    if (follows(words[at + 1]) && NEXT(words, at + 1) > 0) return read(at + 2, addDays(weekStart, rank(day)));
    const inNextWeek = follows(words[at + 1]) ? OF_NEXT_WEEK(words, at + 1) : -1;
    if (inNextWeek > 0) return read(inNextWeek, addDays(weekStart, rank(day)));
    // « lundi 4 janvier », « mardi 05/01 » : le jour et la date doivent dire la même chose.
    const le = words[at + 1]?.t === 'le';
    const full = words[at + 1] && /^,?\s+$/.test(words[at + 1]!.gap) ? calendar(at + (le ? 2 : 1), true) : null;
    if (full) {
      const agree = full.date !== null && weekday(full.date) === day;
      if (agree || !le) return { ...full, date: agree ? full.date : null, kind: 'weekday' };
    }
    const number = spaced(words[at + 1]) ? dayAt(at + 1) : null;
    if (number && !clockAt(words, at + 1) && !TIME_UNIT.test(words[number[0]]?.t ?? '')) {
      const date = nextMonthly(today, number[1]);
      const plain = stands(number[0]) || AFTER_DAY.test(words[number[0]]!.t);
      return read(number[0], plain && date !== null && weekday(date) === day ? date : null);
    }
    // « Arroser les plantes le lundi » : une habitude. « ce lundi », dit un lundi : aujourd'hui ou dans une semaine ?
    return read(at + 1, (article === 'le' && !announced) || (article === 'ce' && same) ? null : next);
  };

  const period = (at: number, article: string): Read | null => {
    const read = (to: number, date: string | null): Read => ({ to, date, kind: 'period' });
    const ofMonth = (to: number, dayIn: (y: number, m: number) => number, month: number): Read => {
      const [end, year] = yearAt(to);
      return read(end, year === null ? nextYearly(today, month, (y) => dayIn(y, month)) : isoOf(year, month, dayIn(year, month)));
    };
    if (article !== 'le') {
      const week = END_OF_WEEK(words, at);
      if (week > 0) {
        if (follows(words[week]) && words[week].t === 'prochaine') return read(week + 1, addDays(weekStart, 4));
        // Le samedi et le dimanche, « la fin de la semaine » est déjà là.
        return read(week, rank(weekday(today)) > 4 ? null : addDays(today, 4 - rank(weekday(today))));
      }
      const month = END_OF_MONTH(words, at);
      if (month > 0) {
        if (follows(words[month]) && NEXT(words, month) > 0) return read(month + 1, endOfMonth(addMonths(`${today.slice(0, 7)}-01`, 1)));
        const named = follows(words[month]) && /^(?:de|d)$/.test(words[month].t) && follows(words[month + 1]) ? monthAt(month + 1, true) : 0;
        return named > 0 ? ofMonth(month + 2, lastDay, named) : read(month, endOfMonth(today));
      }
      const year = END_OF_YEAR(words, at);
      if (year > 0) return follows(words[year]) && words[year].t === 'prochaine' ? read(year + 1, `${partsOf(today)[0] + 1}-12-31`) : read(year, `${today.slice(0, 4)}-12-31`);
      const edge = words[at]?.t ?? '';
      const named = /^(?:debut|fin|mi)$/.test(edge) && follows(words[at + 1]) ? monthAt(at + 1, true) : 0;
      if (named > 0) return ofMonth(at + 2, edge === 'fin' ? lastDay : () => (edge === 'mi' ? 15 : 1), named);
      // « début mars » : le 1er (D-1391) ; « début du mois » seul est trop vague.
      const nextMonthStart = START_OF_NEXT_MONTH(words, at);
      if (nextMonthStart > 0) return read(nextMonthStart, addMonths(`${today.slice(0, 7)}-01`, 1));
      const nextWeekStart = START_OF_NEXT_WEEK(words, at);
      if (nextWeekStart > 0) return read(nextWeekStart, weekStart);
      const nextWeek = NEXT_WEEK(words, at);
      if (nextWeek > 0) return read(nextWeek, weekStart);
    }
    const nextMonth = article === 'la' ? -1 : NEXT_MONTH(words, at);
    return nextMonth > 0 ? read(nextMonth, addMonths(`${today.slice(0, 7)}-01`, 1)) : null;
  };

  /** « dans 3 jours », « sous 8 jours », « d'ici 3 semaines ». */
  const delay = (at: number, within: boolean): Read | null => {
    const start = WITHIN(words, at) > 0 ? at + 1 : within ? at : -1;
    const n = start < 0 || (start > at && !follows(words[start])) ? null : countOf(words[start]);
    const to = n === null || !follows(words[start + 1]) ? -1 : UNIT(words, start + 1);
    if (n === null || to < 0) return null;
    const next = follows(words[to]) ? words[to].t : '';
    // « 3 jours ouvrés », « un mois et demi », « 3 jours après la livraison » : un autre calcul.
    const other = /^(?:ouvres?|ouvrables?|francs?|avant|apres)$/.test(next) || (next === 'et' && (/^demie?$/.test(words[to + 1]?.t ?? '') || countOf(words[to + 1]) !== null));
    const unit = words[start + 1]!.t;
    return { to, date: other || n < 1 ? null : unit.startsWith('jour') ? addDays(today, n) : unit === 'mois' ? addMonths(today, n) : addDays(today, 7 * n), kind: 'delay' };
  };

  const dayAlone = (at: number, article: string, announced: boolean): Read | null => {
    const day = article === 'le' ? dayAt(at) : null;
    if (!day) return null;
    // « le 12 » seul ; suivi d'un mot, c'est souvent autre chose (« le 12 rue… »). « avant le 12 pour… » est sûr.
    const plain = stands(day[0]) || (announced && AFTER_DAY.test(words[day[0]]!.t));
    return { to: day[0], date: plain ? nextMonthly(today, day[1]) : null, kind: 'calendar' };
  };

  // « ne pas livrer avant lundi » : lundi n'est pas une échéance ; « ne pas oublier de payer avant lundi », si.
  const refusal = refusalAt(words);
  const move = movesAt(words, true);
  const between = words.findIndex((w) => w.t === 'entre');
  const max = addMonths(today, 120);

  return (from: number): Span | null => {
    let at = from;
    let limit = false;
    let within = false;
    for (;;) {
      if (at > from && !follows(words[at])) return null;
      const to = firstOf(LIMITS, words, at);
      if (to < 0 && FOR(words, at) < 0) break;
      limit ||= to > 0;
      within = to > 0 && words[at]!.t === 'd';
      at = to > 0 ? to : at + 1;
    }
    const announced = at > from;
    const t = words[at]?.t ?? '';
    const inside = (/^(?:fin|mi|debut)$/.test(words[at + 1]?.t ?? '') && t === 'en') || (t === 'au' && words[at + 1]?.t === 'debut') ? 1 : t === 'a' && words[at + 1]?.t === 'la' && /^(?:fin|mi)$/.test(words[at + 2]?.t ?? '') ? 2 : 0;
    const article = inside === 2 ? 'la' : /^(?:le|la|ce)$/.test(t) && follows(words[at + 1]) ? t : '';
    const core = at + (inside || (article ? 1 : 0));
    const read = near(at) ?? (article === 'la' ? null : (calendar(core, article !== '' || announced) ?? dayOfWeek(core, article, announced) ?? delay(core, within))) ?? (article === 'ce' ? null : (period(core, article) ?? dayAlone(core, article, announced)));
    if (!read) return null;
    let to = read.to;
    for (;;) {
      const more = !follows(words[to]) ? -1 : firstOf(read.kind === 'period' || read.kind === 'delay' ? TAILS : AFTERWARDS, words, to);
      if (more < 0) break;
      to = more;
    }

    const { kind, date } = read;
    const before = follows(words[from]) ? words[from - 1] : undefined;
    const raw = before ? rawOf(before, text) : '';
    /** Le mot d'avant la rattache à autre chose. */
    const ofBefore =
      before !== undefined &&
      (PLANNED.test(raw) ||
        // « entre Noël et le 31 décembre ».
        (before.t === 'et' && between >= 0 && between < from) ||
        (!announced && (NOT_AFTER.has(before.t) || DONE.test(raw) || (kind === 'weekday' && ORDINAL.test(before.t)) || (kind === 'period' && (PREPARES.test(before.t) || /^jours?$/.test(before.t))))));
    const after = follows(words[to]) ? words[to] : undefined;
    /** Le mot d'après en change le sens : « lundi dernier », « lundi de Pâques », « un lundi sur deux » ; « lundi de 9h à 10h » reste un lundi. */
    const ofAfter =
      after !== undefined &&
      (PAST.test(after.t) ||
        EARLIEST(words, to) > 0 ||
        // « dans 2 semaines environ » ; « demain environ 2h » parle de la durée.
        (after.t === 'environ' && countOf(words[to + 1]) === null) ||
        (kind === 'weekday' && (after.t === 'saint' || (/^(?:de|du|des|d)$/.test(after.t) && !isNumber(words[to + 1])) || (after.t === 'sur' && countOf(words[to + 1]) !== null))));
    const ofVerb = limit ? refusal >= 0 && refusal < from : move >= 0 && move < from;
    const outside = date !== null && (date < today || date > max);
    const doubt = words[from]!.quoted || gluedBefore(words, from) || gluedAfter(words, to) || ofBefore || ofAfter || ofVerb || outside;
    return { ...read, from, core, to, announced, said: date, date: doubt ? null : date };
  };
}

/** Deux dates forment une plage ou une liste : « lundi et mardi », « du 4 janvier au 8 », « lundi/mardi ». */
function linked(words: readonly Word[], a: Span, b: Span): boolean {
  if (b.from > a.to) return words.slice(a.to, b.from).every((w) => LINKS.has(w.t));
  const gap = words[b.from]!.gap;
  return /[-‐‑–—/&+→]/.test(gap) || (a.kind === b.kind && a.kind !== 'near' && !b.announced && /^[\s,]*$/.test(gap));
}
/** « les 4 et 5 janvier », « 4 - 8 janvier » : un nombre seul, juste avant, ouvre la plage. */
function openedByNumber(words: readonly Word[], b: Span): boolean {
  const before = words[b.from - 1];
  if (!before) return false;
  if (isNumber(before)) return isNumber(words[b.core]) && /^\s*[-‐‑–—/&+→,]\s*$/.test(words[b.from]!.gap);
  return /^(?:et|ou|a|au)$/.test(before.t) && isNumber(words[b.from - 2]) && follows(before);
}

/** Toutes les dates écrites, dans l'ordre du texte. */
export function readDates(words: readonly Word[], text: string, today: string): DateSpan[] {
  const read = readerOf(words, text, today);
  const spans: Span[] = [];
  for (let i = 0; i < words.length; ) {
    const span = read(i);
    const last = spans[spans.length - 1];
    // « demain, vendredi 25 décembre » : une seule date, dite deux fois.
    if (span && last && span.from === last.to && span.said !== null && span.said === last.said && !span.announced && /^[\s,]*$/.test(words[i]!.gap)) last.to = span.to;
    else if (span) spans.push(span);
    i = span ? span.to : i + 1;
  }
  const inList = new Set<Span>();
  spans.forEach((b, i) => {
    const a = spans[i - 1];
    if (a && linked(words, a, b)) inList.add(a).add(b);
    if (openedByNumber(words, b)) inList.add(b);
  });
  const named = spans.some((s) => s.date !== null && !s.weak);
  return spans.map((s) => ({ from: s.from, to: s.to, date: inList.has(s) || (s.weak && named) ? null : s.date }));
}
