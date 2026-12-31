/**
 * Répétitions écrites en français dans l'ajout rapide (D-1107) : « tous les lundis », « chaque mois », « le 5 de chaque mois », « un lundi sur
 * deux ». Même prudence que pour les dates (D-563) : une tournure qui peut dire autre chose reste dans le titre.
 */
import { firstOnOrAfter, nextOccurrence, nthCode, nthOf, weekdayMask, weekdayOf, weekdaysOf, type RepeatRule } from './automation-dates';
import { addDays } from './dates';
import { countOf, firstOf, follows, gluedAfter, gluedBefore, isNumber, phrase, type Word } from './quick-words';

/** Une tournure de répétition, du mot `from` au mot `to` exclu. */
export interface RepeatSpan {
  from: number;
  to: number;
  rule: RepeatRule;
  /** Jours nommés par la phrase : la première date en découle ; sinon la répétition part du jour donné. */
  dated: boolean;
}

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const dayOf = (w: Word | undefined, plural: boolean): number => (w ? DAYS.findIndex((d) => w.t === d || (plural && w.t === `${d}s`)) : -1);
const MOMENTS = ['au? matin|soir|matins|soirs|midi|midis', 'apres midi'].map(phrase);
const WORKING = ['de travail', 'ouvre|ouvres'].map(phrase);
const EACH_MONTH = phrase('de|du chaque? mois');
const ON_TWO = phrase('sur deux|2');
/** « le 1er lundi du mois », « le dernier vendredi de chaque mois » (D-1391) : rang, 5 pour le dernier. */
const RANKS: Record<string, number> = { premier: 1, premiers: 1, deuxieme: 2, deuxiemes: 2, second: 2, seconds: 2, troisieme: 3, troisiemes: 3, quatrieme: 4, quatriemes: 4, dernier: 5, derniers: 5 };
const RANK_END = /^(?:ers?|es?|emes?|nds?)$/;
/** Le rang lu à cette place, et le mot d'après ; `null` : aucun. */
function rankAt(words: readonly Word[], i: number): { nth: number; to: number } | null {
  const w = words[i];
  if (!w) return null;
  if (RANKS[w.t]) return { nth: RANKS[w.t]!, to: i + 1 };
  return isNumber(w, 1) && w.t >= '1' && w.t <= '4' && words[i + 1]?.gap === '' && RANK_END.test(words[i + 1]!.t) ? { nth: Number(w.t), to: i + 2 } : null;
}
const MON_TO_FRI = 0b0011111;

/** Devant la tournure, ces mots la rattachent à autre chose : « la liste de tous les mois », « sauf chaque lundi ». */
const NOT_AFTER = new Set('de du des d l sauf hors sans pas comme que qu pour entre jusque jusqu'.split(' '));
/** Après la tournure, un mot de liaison ou un article ouvre un complément ; un autre mot peut en changer le sens (« tous les mois impayés »). */
const MAY_FOLLOW = new Set('a au aux le la les l un une pour avec chez dans en sur par vers mon ma mes notre nos'.split(' '));

/** En tête de phrase, ces mots prolongent la tournure au lieu d'ouvrir la tâche : « Chaque lundi férié », « Tous les lundis sauf en août ». */
const NOT_BEFORE = new Set('de du des d sauf hors ou et ferie feries'.split(' '));

function at(words: readonly Word[], i: number): { to: number; rule: RepeatRule; dated: boolean } | null {
  const rule = (to: number, unit: RepeatRule['unit'], every = 1, anchorDay = 1, dated = false) => (every >= 1 && every <= 365 ? { to, rule: { unit, every, anchorDay }, dated } : null);
  const t = (n: number) => (n === i || follows(words[n]) ? (words[n]?.t ?? '') : '');
  /** « lundi », « lundis et jeudis », « lundi, mardi et jeudi » : jours nommés, du mot `from`. */
  const days = (from: number, plural: boolean): { to: number; days: number[] } | null => {
    if (!follows(words[from]) || dayOf(words[from], plural) < 0) return null;
    const found = [dayOf(words[from], plural)];
    let to = from + 1;
    for (;;) {
      const link = words[to]?.t === 'et' ? 1 : 0;
      const next = words[to + link];
      const listed = next && dayOf(next, plural) >= 0 && (link === 1 ? follows(words[to]) && follows(next) : /^\s*,\s*$/.test(next.gap));
      if (!listed) return { to, days: found };
      found.push(dayOf(next, plural));
      to += link + 1;
    }
  };

  /** « 1er lundi du mois », du mot `from`. */
  const nth = (from: number, plural: boolean): ReturnType<typeof rule> => {
    const rank = follows(words[from]) ? rankAt(words, from) : null;
    const weekday = rank && follows(words[rank.to]) ? dayOf(words[rank.to], plural) : -1;
    const end = weekday >= 0 && follows(words[rank!.to + 1]) ? EACH_MONTH(words, rank!.to + 1) : -1;
    // « le 1er lundi du mois prochain » : une seule date, pas une habitude.
    return end > 0 && !(follows(words[end]) && /^(?:prochain|dernier|suivant|passe)$/.test(words[end].t)) ? rule(end, 'monthday', 1, nthCode({ nth: rank!.nth, weekday }), true) : null;
  };
  if (t(i) === 'le' || t(i) === 'chaque') {
    const found = nth(i + 1, false);
    if (found) return found;
  }

  // « le 5 de chaque mois », « le 1er de chaque mois ».
  if (t(i) === 'le' && isNumber(words[i + 1]) && follows(words[i + 1])) {
    const ord = t(i + 2) === 'er' ? 1 : 0;
    const n = Number(words[i + 1]!.t);
    const end = follows(words[i + 2 + ord]) && t(i + 2 + ord) === 'de' && t(i + 3 + ord) === 'chaque' ? EACH_MONTH(words, i + 2 + ord) : -1;
    return end > 0 && n >= 1 && n <= 31 ? rule(end, 'month', 1, n, true) : null;
  }
  // « un lundi sur deux ».
  if (t(i) === 'un' && follows(words[i + 1]) && dayOf(words[i + 1], false) >= 0) {
    const end = follows(words[i + 2]) ? ON_TWO(words, i + 2) : -1;
    return end > 0 ? rule(end, 'weekdays', 2, weekdayMask([dayOf(words[i + 1], false)]), true) : null;
  }
  const each = t(i) === 'chaque';
  if (!each && !(/^tou(?:s|tes)$/.test(t(i)) && t(i + 1) === 'les')) return null;
  let k = each ? i + 1 : i + 2;
  if (!follows(words[k])) return null;
  const ranked = each ? null : nth(k, true);
  if (ranked) return ranked;
  const named = days(k, !each);
  if (named) return rule(named.to, 'weekdays', 1, weekdayMask(named.days), true);
  let every = 1;
  if (!each) {
    const n = countOf(words[k]);
    if (n !== null) {
      // « tous les 5 du mois ».
      const month = isNumber(words[k]) && t(k + 1) === 'du' && t(k + 2) === 'mois' ? k + 3 : -1;
      if (month > 0) return n >= 1 && n <= 31 ? rule(month, 'month', 1, n, true) : null;
      every = n;
      k++;
    }
  }
  const unit = t(k);
  if (/^jours?$/.test(unit)) {
    const working = follows(words[k + 1]) ? firstOf(WORKING, words, k + 1) : -1;
    if (working > 0) return every === 1 ? rule(working, 'weekdays', 1, MON_TO_FRI, true) : null;
    return rule(k + 1, 'day', every);
  }
  if (/^semaines?$/.test(unit)) return rule(k + 1, 'week', every);
  if (unit === 'mois') return rule(k + 1, 'month', every);
  if (/^trimestres?$/.test(unit)) return rule(k + 1, 'month', 3 * every);
  if (/^semestres?$/.test(unit)) return rule(k + 1, 'month', 6 * every);
  if (/^(?:ans?|annees?)$/.test(unit)) return rule(k + 1, 'year', every);
  return null;
}

/** La répétition sûre de la phrase ; `null` : aucune, ou plusieurs. `marks` : mots où commence une date ou une durée, qui peuvent la suivre. */
export function readRepeat(words: readonly Word[], marks: ReadonlySet<number>): RepeatSpan | null {
  const found: (RepeatSpan | null)[] = [];
  for (let i = 0; i < words.length; i++) {
    const read = at(words, i);
    if (!read) continue;
    let { to } = read;
    const moment = follows(words[to]) ? firstOf(MOMENTS, words, to) : -1;
    if (moment > 0) to = moment;
    const before = i > 0 && follows(words[i]) ? words[i - 1]!.t : '';
    const after = follows(words[to]) ? words[to]! : null;
    // En tête de phrase, ce qui suit est la tâche elle-même : « Chaque lundi arroser les plantes ».
    const clear = after === null || (i === 0 ? !NOT_BEFORE.has(after.t) : MAY_FOLLOW.has(after.t) || marks.has(to) || isNumber(after, 3));
    // « tous les mois à partir de lundi » : le début n'est pas lu, la répétition non plus.
    const later = after?.t === 'a' && words[to + 1]?.t === 'partir';
    const sure = clear && !later && !words[i]!.quoted && !gluedBefore(words, i) && !gluedAfter(words, to) && !NOT_AFTER.has(before);
    found.push(sure ? { from: i, to, rule: read.rule, dated: read.dated } : null);
    i = to - 1;
  }
  return found.length === 1 ? found[0]! : null;
}

/** Première date, et règle calée sur elle : « chaque mois » dit le 12 se répète le 12. `from` : date écrite dans la phrase, sinon aujourd'hui. */
export function startRepeat(span: Pick<RepeatSpan, 'rule' | 'dated'>, from: string): { date: string; rule: RepeatRule } {
  const { rule } = span;
  if (!span.dated) return { date: from, rule: { ...rule, anchorDay: Number(from.slice(8, 10)) } };
  if (rule.unit === 'weekdays') {
    const hit = (rule.anchorDay & (1 << weekdayOf(from))) !== 0;
    return { date: hit ? from : (firstOnOrAfter({ ...rule, every: 1 }, from, addDays(from, 1)) ?? from), rule };
  }
  if (rule.unit === 'monthday') return { date: nextOccurrence({ ...rule, every: 1 }, addDays(from, -1)) ?? from, rule };
  // Le mois : le jour voulu, ce mois-ci ou le suivant.
  const day = (month: string) => `${month}-${String(Math.min(rule.anchorDay, new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate())).padStart(2, '0')}`;
  const now = day(from.slice(0, 7));
  return { date: now >= from ? now : firstOnOrAfter(rule, now, from)!, rule };
}


const list = (words: readonly string[]): string => (words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} et ${words.at(-1)!}`);

/** La répétition en mots : « tous les lundis et jeudis », « un lundi sur deux », « le 5 de chaque mois », « tous les 15 jours ». */
export function repeatText({ unit, every, anchorDay }: RepeatRule): string {
  switch (unit) {
    case 'day':
      return every === 1 ? 'chaque jour' : `tous les ${every} jours`;
    case 'workday':
      return every === 1 ? 'chaque jour de travail' : `tous les ${every} jours de travail`;
    case 'week':
      return every === 1 ? 'chaque semaine' : `toutes les ${every} semaines`;
    case 'weekdays': {
      if (every === 1 && anchorDay === MON_TO_FRI) return 'du lundi au vendredi';
      const days = weekdaysOf(anchorDay).map((d) => DAYS[d]!);
      if (every === 1) return `tous les ${list(days.map((d) => `${d}s`))}`;
      return every === 2 && days.length === 1 ? `un ${days[0]} sur deux` : `toutes les ${every} semaines, le ${list(days)}`;
    }
    case 'month':
      return every === 1 ? `le ${anchorDay === 1 ? '1er' : anchorDay} de chaque mois` : `tous les ${every} mois, le ${anchorDay === 1 ? '1er' : anchorDay}`;
    case 'monthday': {
      const at = nthOf(anchorDay);
      const day = at ? `le ${['1er', '2e', '3e', '4e', 'dernier'][at.nth - 1]} ${DAYS[at.weekday]}` : '';
      return every === 1 ? `${day} de chaque mois` : `tous les ${every} mois, ${day}`;
    }
    case 'year':
      return every === 1 ? 'chaque année' : `tous les ${every} ans`;
  }
}

export interface RepeatChoice {
  key: string;
  rule: RepeatRule;
}
/** Répétitions proposées pour une échéance, de la plus courante à la plus rare ; celle en place (`now`) y figure toujours. */
export function repeatChoices(dueOn: string, now: RepeatRule | null): RepeatChoice[] {
  const day = Number(dueOn.slice(8, 10));
  const rules: RepeatRule[] = [
    { unit: 'day', every: 1, anchorDay: day },
    { unit: 'weekdays', every: 1, anchorDay: MON_TO_FRI },
    { unit: 'weekdays', every: 1, anchorDay: weekdayMask([weekdayOf(dueOn)]) },
    { unit: 'weekdays', every: 2, anchorDay: weekdayMask([weekdayOf(dueOn)]) },
    { unit: 'month', every: 1, anchorDay: day },
    { unit: 'month', every: 3, anchorDay: day },
    { unit: 'year', every: 1, anchorDay: day },
  ];
  const text = now && repeatText(now);
  const all = now && !rules.some((r) => repeatText(r) === text) ? [now, ...rules] : rules;
  return all.map((rule) => ({ key: repeatText(rule), rule }));
}
