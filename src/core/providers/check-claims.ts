/**
 * Contredire l'IA (D-1013) : ce qu'une réponse affirme d'un élément cité (état, retard, date, montant) est comparé à l'élément. Fonction pure.
 *
 * Une fausse alerte ferait perdre confiance dans les vraies : seule une affirmation claire est jugée. Ne le sont pas : une question, une
 * supposition, une proposition de changement, le futur, un total ou un ordre de grandeur, ni une valeur écrite quelque part dans l'élément.
 * Ne rien signaler ne veut donc pas dire que la réponse est juste.
 */
import { formatDateFr, isIsoDate } from '../domain/dates';
import { foldText, plural } from '../domain/text';
import { amountsIn } from './anonymize';

/** Dit dans la trace aussi : un nombre, jamais ce que la réponse contient. */
export const CLAIMS_WARNING = (n: number): string => `${plural(n, 'écart', 'écarts')} entre la réponse et vos éléments : voyez les sources citées.`;

export type StateCategory = 'todo' | 'active' | 'done' | 'cancelled';

export interface CheckedState {
  label: string;
  category: StateCategory;
}

/** Ce que l'élément dit vraiment, sur ce poste. */
export interface ClaimFacts {
  /** Référence, telle que la réponse la cite. */
  ref: string;
  title: string;
  /** État ; `null` : type sans états. */
  state: CheckedState | null;
  /** Les états possibles de ce type. */
  states: readonly CheckedState[];
  done: boolean;
  late: boolean;
  /** Dates de ses champs (AAAA-MM-JJ) ; la première est son échéance. */
  dates: readonly string[];
  amounts: readonly number[];
  /** Ses textes : une date ou un montant qui y est écrit peut être cité. */
  texts: readonly string[];
}

const REF = /\[([\p{L}][\p{L}\p{N}]{0,40}-\d+(?: ?[,;] ?[\p{L}][\p{L}\p{N}]{0,40}-\d+)*)\]|(?<![\p{L}\p{N}-])(\p{Lu}[\p{Lu}\p{N}]{0,40}-\d+)(?![\p{L}\p{N}-])/gu;
const GAPS_MAX = 4;

/** Ce qui retire à un passage sa valeur d'affirmation sur l'élément tel qu'il est. Texte plié (sans accents ni casse). */
const NOT_A_FACT =
  /\?|(?<![a-z])(?:si|s['’](?:il|elle|ils|elles)|quand|lorsqu\w*|une fois|des qu\w*|apres qu\w*|avant qu\w*|tant qu\w*|jusqu\w*|pour qu\w*|supposons|imaginons|hypothese|sera|seront|serait|seraient|devra|devront|doit|doivent|devrait|devraient|pourra|pourrait|pourraient|peut|peuvent|propos\w+|sugger\w+|recommand\w+|conseill\w+|pass(?:er|ez)|fix(?:er|ez)|decal\w+|report(?:er|ez)|repouss\w+|avanc(?:er|ez)|deplac\w+|chang(?:er|ez)|modifi(?:er|ez)|marqu(?:er|ez)|nouvelle|nouveau|etait|etaient|devait|initialement|auparavant|avant le \d+[^,]*, elle)(?![a-z])/;
/** Ce qui suit parle souvent d'autre chose que de l'élément (« bloquée par une décision qui est terminée »). */
const SUBORDINATE = /(?<![a-z])(?:qui|que|qu['’]|dont|car|parce|puisque?|lequel|laquelle)(?![a-z])/;
/** Un montant de plusieurs éléments, un reste ou un ordre de grandeur n'est pas celui de l'élément. */
const NOT_ITS_AMOUNT = /(?<![a-z])(?:total\w*|totaux|ecart\w*|difference|reste|restant\w*|environ|pres de|plus de|moins de|autour de|jusqu\w*|entre|somme|cumul\w*|ensemble|depass\w*|budget (?:du|de) projet|budget global|sur un budget|du budget|par (?:jour|mois|an|poste|personne|unite)|dont)(?![a-z])/;

const ADVERBS = String.raw`(?:(?:deja|bien|maintenant|desormais|actuellement|toujours|encore|donc|aussi|egalement|completement|entierement|officiellement|aujourd['’]hui)\s+)*`;
const COPULA = String.raw`(?:est|sont|reste|restent|a ete|ont ete)`;
const NEGATED = String.raw`(?:n['’](?:est|a|ont)|ne (?:sont|reste|restent))`;

/** Mots courants qui disent une catégorie, quels que soient les mots de la méthode. */
const COMMON: readonly (readonly [string, StateCategory])[] = [
  [String.raw`termine(?:e|s|es)?|acheve(?:e|s|es)?|finie?s?|clotur(?:e|ee|es|ees)|cloes?|clos|realise(?:e|s|es)?`, 'done'],
  [String.raw`en cours(?! d)`, 'active'],
  [String.raw`a faire|pas (?:encore )?(?:commence|demarre)(?:e|s|es)?|non (?:commence|demarre)(?:e|s|es)?`, 'todo'],
  [String.raw`annule(?:e|s|es)?|abandonne(?:e|s|es)?`, 'cancelled'],
];
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Un libellé d'état accepte le féminin et le pluriel : « Validé » se lit dans « validées ». */
const labelPattern = (label: string): string => foldText(label).trim().split(/\s+/).map((w) => escaped(w.replace(/(?:es|e|s)$/, (end) => (w.length - end.length >= 3 ? '' : end))) + '(?:es|e|s)?').join(String.raw`\s+`);

interface Segment {
  text: string;
  refs: string[];
}

/** Phrases et lignes ; le point d'un nombre ou d'une abréviation d'une lettre ne coupe pas. */
const sentences = (text: string): string[] => text.split(/\n+|(?<=[!?;])\s+|(?<=[^\s.]{2}\.)\s+(?=[\p{Lu}[(«*-])/u).filter((s) => s.trim());

/** Partage une phrase entre les éléments qu'elle cite : à chacun ce qui le suit si la phrase s'ouvre par une référence, sinon ce qui le précède. */
function segments(sentence: string, known: ReadonlySet<string>): Segment[] {
  const groups: { start: number; end: number; refs: string[] }[] = [];
  for (const m of sentence.matchAll(REF)) {
    const refs = (m[1] ?? m[2]!).split(/[,;]/).map((r) => r.trim());
    // Une référence sans crochets n'en est une que si elle est connue (« ISO-27001 »).
    if (m[2] !== undefined && !known.has(m[2])) continue;
    const last = groups.at(-1);
    if (last && /^[\s,;&]*(?:et|ou|ainsi que)?[\s,;]*$/.test(sentence.slice(last.end, m.index))) {
      last.refs.push(...refs);
      last.end = m.index + m[0].length;
    } else groups.push({ start: m.index, end: m.index + m[0].length, refs });
  }
  if (groups.length === 0) return [];
  if (groups.length === 1) return [{ refs: groups[0]!.refs, text: `${sentence.slice(0, groups[0]!.start)} ${sentence.slice(groups[0]!.end)}` }];
  const opens = !/[\p{L}\p{N}]/u.test(sentence.slice(0, groups[0]!.start));
  return groups.map((g, i) => ({ refs: g.refs, text: opens ? sentence.slice(g.end, groups[i + 1]?.start ?? sentence.length) : sentence.slice(groups[i - 1]?.end ?? 0, g.start) }));
}

const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const DATE_TEXT = String.raw`\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}(?:er)?\s+(?:${MONTHS.join('|')})(?:\s+\d{4})?`;

/** Fin d'une date AAAA-MM-JJ : entière, ou « -MM-JJ » si l'année n'est pas dite. `null` : pas une date. */
function dateEnd(written: string): string | null {
  const two = (n: string | number) => String(n).padStart(2, '0');
  let y = '';
  let m: string;
  let d: string;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(written);
  const slashed = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(written);
  if (iso) [y, m, d] = [iso[1]!, iso[2]!, iso[3]!];
  else if (slashed) [y, m, d] = [slashed[3] ? (slashed[3].length === 2 ? `20${slashed[3]}` : slashed[3]) : '', two(slashed[2]!), two(slashed[1]!)];
  else {
    const words = /^(\d{1,2})(?:er)?\s+([a-z]+)(?:\s+(\d{4}))?$/.exec(written);
    if (!words) return null;
    [y, m, d] = [words[3] ?? '', two(MONTHS.indexOf(words[2]!) + 1), two(words[1]!)];
  }
  // Année bissextile à défaut d'année : le 29 février existe.
  return isIsoDate(`${y || '2028'}-${m}-${d}`) ? `${y}-${m}-${d}` : null;
}
const datesIn = (folded: string): string[] => [...folded.matchAll(new RegExp(String.raw`(?<!\d)(?:${DATE_TEXT})(?!\d)`, 'g'))].flatMap((m) => dateEnd(m[0]) ?? []);

const said = (words: string) => `« ${words.trim().replace(/\s+/g, ' ')} »`;
const listed = (values: readonly string[]) => (values.length > 1 ? `${values.slice(0, -1).join(', ')} et ${values.at(-1)!}` : values[0]!);

/** Ce que la réponse dit de l'état, contre l'état de l'élément ; `null` : rien de contraire. */
function stateGap(folded: string, raw: string, f: ClaimFacts): string | null {
  const actual = f.state ? `son état est « ${f.state.label} »` : f.done ? 'il est marqué terminé' : 'il n’est pas marqué terminé';
  const category: StateCategory | null = f.state?.category ?? (f.done ? 'done' : null);
  const quote = (m: RegExpExecArray, group: string) => said(raw.slice(m.index + m[0].length - group.length, m.index + m[0].length));
  // Une affirmation suit « est », « état : », ou un signe qui sépare (« [A-1] Relancer : en cours, … »).
  const claimed = (words: string) => new RegExp(String.raw`(?:(?<![a-z'’])${COPULA}\s+${ADVERBS}|(?:etat|statut)\s*:\s*[«"]?\s*|(?:^|[—–:,(]|\s-)\s*)(${words})(?=\s*(?:$|[.,;:!)»"—–]|\s(?:et|mais|depuis|avec|-)(?![a-z])))`).exec(folded);
  const denied = new RegExp(String.raw`${NEGATED}\s+(?:toujours\s+)?(?:pas|plus)\s+(?:ete\s+)?${ADVERBS}(${COMMON[0]![0]})(?![a-z])`).exec(folded);
  if (denied) return category === 'done' ? `La réponse dit que l’élément n’est pas ${said(raw.slice(denied.index + denied[0].length - denied[1]!.length, denied.index + denied[0].length))} : ${actual}.` : null;
  for (const [words, expected] of COMMON) {
    const m = claimed(words);
    if (!m) continue;
    if (category === null ? expected !== 'done' : category === expected) return null;
    // Le mot peut être celui de la méthode, rangé autrement : « Clos » pour un état annulé.
    if (f.state && new RegExp(`^${labelPattern(f.state.label)}$`).test(m[1]!)) return null;
    return `La réponse dit ${quote(m, m[1]!)} : ${actual}.`;
  }
  if (!f.state) return null;
  // Les états de la méthode, le plus long d'abord : « Validé par le comité » avant « Validé ».
  for (const s of [...f.states].sort((a, b) => b.label.length - a.label.length)) {
    const m = claimed(labelPattern(s.label));
    if (!m) continue;
    return foldText(s.label) === foldText(f.state.label) ? null : `La réponse dit ${quote(m, m[1]!)} : ${actual}.`;
  }
  return null;
}

function lateGap(folded: string, f: ClaimFacts): string | null {
  const late = new RegExp(String.raw`(?<![a-z'’])(?:${COPULA}\s+${ADVERBS}|[,:(]\s*)en retard(?![a-z])`).test(folded);
  const onTime = new RegExp(String.raw`${NEGATED}\s+(?:pas|plus)\s+${ADVERBS}en retard`).test(folded);
  if (onTime) return f.late ? 'La réponse dit que l’élément n’est pas en retard : il l’est.' : null;
  if (!late || f.late) return null;
  return `La réponse dit « en retard » : l’élément ne l’est pas${f.done ? ', il est terminé' : f.dates[0] ? `, sa date est le ${formatDateFr(f.dates[0])}` : ', il n’a pas de date'}.`;
}

const DATE_ROLE = new RegExp(String.raw`(?<![a-z])(?:echeance|date limite|date prevue|prevue?s?|attendue?s?|due?s? (?:le|pour)|au plus tard|a rendre|a terminer|a livrer|a decider|commence|demarre|debute?)(?![a-z])[^\d.;]{0,30}?(?<!\d)(${DATE_TEXT})(?!\d)`, 'g');

function dateGap(folded: string, raw: string, f: ClaimFacts, multiple: boolean): string | null {
  if (multiple) return null;
  const known = [...f.dates, ...f.texts.flatMap((t) => datesIn(foldText(t)))];
  for (const m of folded.matchAll(DATE_ROLE)) {
    const end = dateEnd(m[1]!);
    if (end === null || known.some((d) => d.endsWith(end) || end.endsWith(d))) continue;
    const at = m.index + m[0].length;
    return `La réponse donne la date ${said(raw.slice(at - m[1]!.length, at))} : ${f.dates.length ? `l’élément porte ${listed([...new Set(f.dates)].slice(0, 3).map((d) => `le ${formatDateFr(d)}`))}` : 'l’élément n’a pas de date'}.`;
  }
  return null;
}

const money = (n: number) => `${n.toLocaleString('fr-FR')} €`;

function amountGap(folded: string, raw: string, f: ClaimFacts, multiple: boolean): string | null {
  if (multiple || NOT_ITS_AMOUNT.test(folded)) return null;
  const known = [...f.amounts, ...f.texts.flatMap((t) => amountsIn(t).flatMap((a) => a.values))];
  for (const a of amountsIn(raw)) {
    if (a.values.some((v) => known.some((k) => Math.abs(Math.abs(k) - Math.abs(v)) <= a.margin))) continue;
    const own = [...new Set(f.amounts)];
    return `La réponse donne le montant ${said(a.written)} : ${own.length ? `l’élément porte ${listed(own.slice(0, 3).map(money))}` : 'l’élément n’a pas de montant'}.`;
  }
  return null;
}

/** Les titres sont retirés : « Vérifier que le lot est terminé » n'affirme rien. */
function withoutTitles(text: string, facts: readonly ClaimFacts[]): string {
  let out = text;
  for (const title of [...new Set(facts.map((f) => f.title.trim()))].filter((t) => t.length >= 4).sort((a, b) => b.length - a.length)) out = out.replace(new RegExp(escaped(title), 'giu'), ' ');
  return out;
}

/** Référence → ce que la réponse en dit de contraire à l'élément, en phrases ; les références sans écart n'y sont pas. */
export function checkClaims(answer: string, facts: readonly ClaimFacts[]): Map<string, string[]> {
  const byRef = new Map(facts.map((f) => [f.ref, f]));
  const out = new Map<string, string[]>();
  if (byRef.size === 0) return out;
  // Gras et italique d'une réponse : « est **terminée** ».
  const text = withoutTitles(answer.normalize('NFC').replace(/\*+|__/g, ''), facts);
  const known = new Set(byRef.keys());
  for (const sentence of sentences(text)) {
    const question = /\?\s*$/.test(sentence);
    for (const { refs, text: raw } of question ? [] : segments(sentence, known)) {
      // Même longueur dans les deux écritures : une place lue dans l'une vaut dans l'autre.
      const folded = [...raw].map((c) => { const x = foldText(c); return x.length === c.length ? x : c.toLowerCase().length === c.length ? c.toLowerCase() : c; }).join('');
      if (NOT_A_FACT.test(folded)) continue;
      for (const ref of new Set(refs)) {
        const f = byRef.get(ref);
        if (!f) continue;
        const multiple = refs.length > 1;
        const main = folded.slice(0, SUBORDINATE.exec(folded)?.index ?? folded.length);
        const gaps = [stateGap(main, raw, f), lateGap(main, f), dateGap(folded, raw, f, multiple), amountGap(folded, raw, f, multiple)].filter((g): g is string => g !== null);
        if (gaps.length) out.set(ref, [...new Set([...(out.get(ref) ?? []), ...gaps])].slice(0, GAPS_MAX));
      }
    }
  }
  return out;
}
