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

/** Ce qui retire à une phrase sa valeur d'affirmation sur l'élément tel qu'il est. Texte plié (sans accents ni casse). */
const NOT_A_FACT =
  /\?|(?<![a-z])(?:si|s['’](?:il|elle|ils|elles)|quand|lorsqu\w*|une fois|des qu\w*|apres qu\w*|avant qu\w*|tant qu\w*|jusqu\w*|pour qu\w*|supposons|imaginons|hypothese|sera|seront|serait|seraient|devra|devront|doit|doivent|devrait|devraient|pourra|pourrait|pourraient|peut|peuvent|propos\w+|sugger\w+|recommand\w+|conseill\w+|pass(?:er|ez)|fix(?:er|ez)|decal\w+|report(?:er|ez)|repouss\w+|avanc(?:er|ez)|deplac\w+|chang(?:er|ez)|modifi(?:er|ez)|marqu(?:er|ez)|nouvelle|nouveau|etait|etaient|devait|initialement|auparavant)(?![a-z])/;

const PRONOUN = String.raw`(?:(?:elle|elles|il|ils|qui|et|mais|puis|donc|ainsi)\s+)*`;
const ADVERBS = String.raw`(?:(?:deja|bien|maintenant|desormais|actuellement|toujours|encore|donc|aussi|egalement|completement|entierement|officiellement|aujourd['’]hui)\s+)*`;
const COPULA = String.raw`(?:est|sont|reste|restent|a ete|ont ete)`;
/** Fin d'une proposition, ou ce qui la précise sans changer ce qu'elle dit. */
const TAIL = String.raw`(?=\s*$|\s+depuis\s|\s+(?:le|au)\s+\d)`;
/** L'élément nommé par son genre : « l'action », « cette décision ». Le titre, lui, est déjà retiré. */
const ELEMENT = String.raw`(?:(?:l['’]|(?:la|le|les|cette|ce|cet|ces)\s+)(?:action|tache|decision|risque|jalon|livrable|demande|sujet|element|anomalie|exigence|changement|probleme)s?\s+)`;
/** Une proposition qui prend un autre sujet que l'élément. */
const OTHER_SUBJECT = /^(?:et |mais |puis )?(?:l['’]|(?:le|la|les|un|une|des|ce|cet|cette|ces|chaque|tout|toute|toutes|tous|on|nous|vous|reste|son|sa|ses)\s)/;

/** Mots courants qui disent une catégorie, quels que soient les mots de la méthode. */
const COMMON: readonly (readonly [string, StateCategory])[] = [
  [String.raw`termine(?:e|s|es)?|acheve(?:e|s|es)?|finie?s?|clotur(?:e|ee|es|ees)|cloes?|clos|realise(?:e|s|es)?`, 'done'],
  [String.raw`en cours`, 'active'],
  [String.raw`a faire|pas (?:encore )?(?:commence|demarre)(?:e|s|es)?|non (?:commence|demarre)(?:e|s|es)?`, 'todo'],
  [String.raw`annule(?:e|s|es)?|abandonne(?:e|s|es)?`, 'cancelled'],
];
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Un libellé d'état accepte le féminin et le pluriel : « Validé » se lit dans « validées ». */
const labelPattern = (label: string): string => foldText(label).trim().split(/\s+/).map((w) => escaped(w.replace(/(?:es|e|s)$/, (end) => (w.length - end.length >= 3 ? '' : end))) + '(?:es|e|s)?').join(String.raw`\s+`);

/** Phrases et lignes ; le point d'un nombre ou d'une abréviation d'une lettre ne coupe pas. */
const sentences = (text: string): string[] => text.split(/\n+|(?<=[!?;])\s+|(?<=[^\s.]{2}\.)\s+(?=[\p{Lu}[(«*-])/u).filter((s) => s.trim());

interface Clause {
  raw: string;
  folded: string;
}
/** Même longueur dans les deux écritures : une place lue dans l'une vaut dans l'autre. */
const fold = (raw: string): string => [...raw].map((c) => { const x = foldText(c); return x.length === c.length ? x : c.toLowerCase().length === c.length ? c.toLowerCase() : c; }).join('');

/** Propositions d'un texte, dans l'ordre. « état : », « échéance : » restent avec leur valeur. */
function clauses(text: string): Clause[] {
  const joined = text.replace(/(?<=(?:[ée]tat|statut|[ée]ch[ée]ance|date(?: limite| pr[ée]vue)?|montant|co[uû]t|budget))\s*:\s*/giu, ' ');
  return joined.split(/[;:()|—–«»"]|,(?!\d)|\.(?=\s|$)|\s-\s|\s(?=(?:et|mais|avec|pour)\s)/u).flatMap((part) => {
    const raw = part.trim();
    return /[\p{L}\p{N}]/u.test(raw) ? [{ raw, folded: fold(raw) }] : [];
  });
}

/** Les propositions qui parlent de l'élément : on s'arrête à la première qui prend un autre sujet. */
function aboutIt(list: readonly Clause[]): Clause[] {
  const stop = list.findIndex((c) => OTHER_SUBJECT.test(c.folded) && !/^(?:et |mais )?(?:son |sa |l['’]|la |le )(?:echeance|date|montant|cout|budget|etat|statut)(?![a-z])/.test(c.folded));
  return stop < 0 ? [...list] : list.slice(0, stop);
}

/**
 * Ce qu'une phrase dit de chaque élément cité : ce qui suit sa référence, jusqu'à la suivante ou jusqu'à un autre sujet ; et ce qui la précède quand
 * la proposition a pour sujet l'élément lui-même (« L'action est terminée [A-1] »).
 */
function statements(sentence: string, known: ReadonlySet<string>): { refs: string[]; clauses: Clause[] }[] {
  const groups: { start: number; end: number; refs: string[]; open: boolean }[] = [];
  for (const m of sentence.matchAll(REF)) {
    const refs = (m[1] ?? m[2]!).split(/[,;]/).map((r) => r.trim());
    // Une référence sans crochets n'en est une que si elle est connue (« ISO-27001 »).
    if (m[2] !== undefined && !known.has(m[2])) continue;
    const last = groups.at(-1);
    const between = last ? sentence.slice(last.end, m.index) : '';
    if (last && /^\s*(?:,|&|et|ainsi que)\s*$/.test(between)) {
      last.refs.push(...refs);
      last.end = m.index + m[0].length;
      last.open = between.trim() === ',';
    } else groups.push({ start: m.index, end: m.index + m[0].length, refs, open: false });
  }
  return groups.map((g, i) => {
    // « Contrairement à [A-2], [A-1] est… » : une virgule seule ne dit pas que les deux partagent la suite.
    const refs = g.open ? g.refs.slice(-1) : g.refs;
    const before = clauses(sentence.slice(groups[i - 1]?.end ?? 0, g.start)).at(-1);
    const own = before && new RegExp(String.raw`^${PRONOUN}${ELEMENT}?(?=${COPULA}\s|n['’]|ne\s|cout|s['’]eleve)`).exec(before.folded);
    const head = own && own[0].length + 1 < before.folded.length ? [{ raw: before.raw.slice(own[0].length), folded: before.folded.slice(own[0].length) }] : [];
    return { refs, clauses: [...head, ...aboutIt(clauses(sentence.slice(g.end, groups[i + 1]?.start ?? sentence.length)))] };
  });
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
function stateGap({ raw, folded }: Clause, f: ClaimFacts): string | null {
  const actual = f.state ? `son état est « ${f.state.label} »` : f.done ? 'il est marqué terminé' : 'il n’est pas marqué terminé';
  const category: StateCategory | null = f.state?.category ?? (f.done ? 'done' : null);
  const claimed = (words: string) => new RegExp(String.raw`^${PRONOUN}(?:${COPULA}\s+${ADVERBS}|((?:(?:l['’]|son\s+)?(?:etat|statut))\s+(?:est\s+)?)|${ADVERBS})(${words})${TAIL}`).exec(folded);
  const quote = (m: RegExpExecArray) => said(raw.slice(m.index + m[0].length - m[2]!.length, m.index + m[0].length));
  const denied = new RegExp(String.raw`^${PRONOUN}(?:n['’](?:est|a|ont)|ne (?:sont|reste|restent))\s+(?:toujours\s+)?(?:pas|plus)\s+(?:ete\s+)?${ADVERBS}(${COMMON[0]![0]})${TAIL}`).exec(folded);
  if (denied) return category === 'done' ? `La réponse dit que l’élément n’est pas ${said(raw.slice(denied[0].length - denied[1]!.length, denied[0].length))} : ${actual}.` : null;
  // « est à faire », « est à valider » disent ce qui reste à faire, pas l'état : contredit seulement par un élément fini, sauf après « état : ».
  const closed = category === 'done' || category === 'cancelled';
  for (const [words, expected] of COMMON) {
    const m = claimed(words);
    if (!m) continue;
    if (category === null ? expected !== 'done' : category === expected) return null;
    if (expected === 'todo' && !closed && m[1] === undefined) return null;
    // Le mot peut être celui de la méthode, rangé autrement : « Clos » pour un état annulé.
    if (f.state && new RegExp(`^${labelPattern(f.state.label)}$`).test(m[2]!)) return null;
    return `La réponse dit ${quote(m)} : ${actual}.`;
  }
  if (!f.state) return null;
  // Les états de la méthode, le plus long d'abord : « Validé par le comité » avant « Validé ».
  for (const s of [...f.states].sort((a, b) => b.label.length - a.label.length)) {
    const m = claimed(labelPattern(s.label));
    if (!m) continue;
    if (foldText(s.label) === foldText(f.state.label) || (/^a /.test(foldText(s.label)) && !closed && m[1] === undefined)) return null;
    return `La réponse dit ${quote(m)} : ${actual}.`;
  }
  return null;
}

const LATE = new RegExp(String.raw`^${PRONOUN}(?:${COPULA}\s+)?${ADVERBS}en retard(?:\s+de\s+\d+\s+\w+)?${TAIL}`);
const ON_TIME = new RegExp(String.raw`^${PRONOUN}(?:n['’]est|ne sont)\s+(?:pas|plus)\s+${ADVERBS}en retard${TAIL}`);
function lateGap({ folded }: Clause, f: ClaimFacts): string | null {
  if (ON_TIME.test(folded)) return f.late ? 'La réponse dit que l’élément n’est pas en retard : il l’est.' : null;
  if (!LATE.test(folded) || f.late) return null;
  return `La réponse dit « en retard » : l’élément ne l’est pas${f.done ? ', il est terminé' : f.dates[0] ? `, sa date est le ${formatDateFr(f.dates[0])}` : ', il n’a pas de date'}.`;
}

const DATE_CLAIM = new RegExp(String.raw`^${PRONOUN}(?:(?:avec|pour|a)\s+)?(?:${COPULA}\s+${ADVERBS})?(?:(?:l['’]|son\s+|une\s+|sa\s+|la\s+)?(?:echeance|date limite|date prevue)|prevue?s?|attendue?s?|due?s?|au plus tard|a rendre|a terminer|a livrer|a decider)(?:\s+(?:est|fixee|prevue|le|pour|au|du|avant))*\s*(${DATE_TEXT})(?!\d)`);

function dateGap({ raw, folded }: Clause, f: ClaimFacts): string | null {
  const m = DATE_CLAIM.exec(folded);
  const end = m && dateEnd(m[1]!);
  if (!m || !end) return null;
  const known = [...f.dates, ...f.texts.flatMap((t) => datesIn(foldText(t)))];
  if (known.some((d) => d.endsWith(end) || end.endsWith(d))) return null;
  return `La réponse donne la date ${said(raw.slice(m[0].length - m[1]!.length, m[0].length))} : ${f.dates.length ? `l’élément porte ${listed([...new Set(f.dates)].slice(0, 3).map((d) => `le ${formatDateFr(d)}`))}` : 'l’élément n’a pas de date'}.`;
}

const money = (n: number) => `${n.toLocaleString('fr-FR')} €`;
/** Un montant dit de l'élément : après « coûte », « montant », ou seul entre deux signes. */
const AMOUNT_CLAIM = new RegExp(String.raw`^${PRONOUN}(?:avec\s+|pour\s+)?(?:coute(?:nt)?|a coute|s['’]eleve(?:nt)? a|represente(?:nt)?|est (?:estimee?|chiffree?|evaluee?) a|(?:son|un|le|d['’]un)?\s*(?:montant|cout|budget)(?:\s+est)?(?:\s+de)?)?\s*$`);

/** Un seul montant connu parmi ceux qui sont dits suffit : « 12 500 € HT, soit 15 000 € TTC ». */
function amountGap(list: readonly Clause[], f: ClaimFacts): string | null {
  const known = [...f.amounts, ...f.texts.flatMap((t) => amountsIn(t).flatMap((a) => a.values))];
  const amounts = list.flatMap((c) => amountsIn(c.raw).map((a) => ({ ...a, claimed: AMOUNT_CLAIM.test(c.folded.slice(0, a.start)) })));
  if (amounts.some((a) => a.values.some((v) => known.some((k) => Math.abs(Math.abs(k) - Math.abs(v)) <= a.margin)))) return null;
  const wrong = amounts.find((a) => a.claimed);
  if (!wrong) return null;
  const own = [...new Set(f.amounts)];
  return `La réponse donne le montant ${said(wrong.written)} : ${own.length ? `l’élément porte ${listed(own.slice(0, 3).map(money))}` : 'l’élément n’a pas de montant'}.`;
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
    if (NOT_A_FACT.test(fold(sentence))) continue;
    for (const { refs, clauses: list } of statements(sentence, known)) {
      for (const ref of new Set(refs)) {
        const f = byRef.get(ref);
        if (!f) continue;
        const gaps = list.flatMap((c) => [stateGap(c, f), lateGap(c, f), ...(refs.length > 1 ? [] : [dateGap(c, f)])]);
        if (refs.length === 1) gaps.push(amountGap(list, f));
        const found = gaps.filter((g): g is string => g !== null);
        if (found.length) out.set(ref, [...new Set([...(out.get(ref) ?? []), ...found])].slice(0, GAPS_MAX));
      }
    }
  }
  return out;
}
