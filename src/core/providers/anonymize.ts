/**
 * Masquage avant l'envoi à une IA en ligne (chantier IA-ANON, étape 1 ; UC-41 ; D-255, D-256) — fonctions **pures** :
 * rien n'est lu, écrit ni envoyé ici.
 *
 * `maskText` remplace dans un texte les noms connus, les adresses de courriel, les téléphones, les montants et les
 * adresses postales reconnues par des **étiquettes stables** (« Personne 1 », « Courriel 1 », « Téléphone 1 »,
 * « Montant A », « Adresse 1 »), numérotées dans l'ordre de première apparition : même texte et mêmes noms connus, même
 * texte masqué et même table (l'aperçu et l'envoi se recalculent à l'identique). La **table de correspondance** rendue
 * n'existe qu'en mémoire, le temps d'une demande : l'appelant ne la garde, ne l'écrit et ne l'envoie jamais.
 * `unmaskText` et `unmaskReply` retraduisent une réponse sur le poste.
 *
 * Règles :
 * - le texte est d'abord mis en **forme composée** (NFC) : un texte en accents décomposés serait sinon mal reconnu ;
 * - **même personne, même étiquette** : l'appelant passe les écritures d'une même personne dans un même groupe (regroupées
 *   par la liste des personnes, `personResolver`) ; l'étiquette est retraduite par la première écriture du groupe ;
 * - **chercher un nom dans un texte** n'est pas comparer deux noms : la recherche se fait en mots entiers sur la forme de
 *   `normalizeLabel` (`domain/text.ts`, règle existante CH-12 : casse, accents, ponctuation), pour qu'une variante de casse
 *   d'un nom connu ne parte jamais en clair ; aucune règle de comparaison nouvelle. Le nom le plus long d'abord ; les mots
 *   d'un nom connu écrits dans un autre ordre (« MARTIN Jean », « Martin, Jean ») sont reconnus aussi ;
 * - un nom d'une ou deux lettres n'est pas cherché (il masquerait des mots ordinaires) ; le **nom de famille seul** d'une
 *   personne connue est masqué à partir de quatre lettres (réponse du propriétaire, 2026-11-19 : « Oui, 4 lettres et + » —
 *   « Martin » oui, « Roy » non) : sous l'étiquette de la personne quand elle seule le porte ; sous une étiquette propre au
 *   nom, retraduite par le mot écrit et jamais par l'une des personnes, quand plusieurs personnes connues le portent. Un
 *   prénom écrit seul n'est pas reconnu ;
 * - montants : tout nombre suivi ou précédé d'une devise (casse indifférente ; milliers séparés par une espace, un point,
 *   une virgule ou une apostrophe), et tout nombre égal à un montant connu du projet ; un autre nombre (date, quantité,
 *   référence) reste ;
 * - zones protégées, jamais masquées : les textes exacts passés dans `protect` (références citées « [A-12] », balises du
 *   délimiteur), les dates et les étiquettes déjà écrites. Une donnée qui **chevauche** une zone protégée ou une autre
 *   donnée est **rognée**, jamais abandonnée : ce qui dépasse est masqué ;
 * - un texte qui porte déjà « Personne 3 » ou « Montant B » : les étiquettes neuves commencent après, celles du texte ne
 *   sont ni retraduites ni signalées ; mais « Téléphone 06 12 34 56 78 », « Adresse 12 rue Victor Hugo » ou « Personne
 *   12 500 € » ne sont pas des étiquettes : dès qu'une donnée reconnue déborde de la portée de l'étiquette, la donnée est
 *   masquée en entier. « Montant HT », « Montant TTC » et « Montant TVA » ne sont jamais des étiquettes. Une étiquette
 *   inconnue dans une réponse reste telle quelle, avec une mention.
 */
import { normalizeLabel } from '../domain/text';
import { extractJsonObject } from './assistants';

export const MASK_KINDS = ['person', 'email', 'phone', 'amount', 'address'] as const;
export type MaskKind = (typeof MASK_KINDS)[number];

/** Ce que le poste sait et doit masquer : écritures groupées par personne, montants du projet. */
export interface KnownData {
  /** Un groupe par personne : son nom d'abord, puis ses autres écritures. */
  people: readonly (readonly string[])[];
  /** Montants connus du projet (valeurs des champs de montant). */
  amounts: readonly number[];
}

export const NO_KNOWN_DATA: KnownData = { people: [], amounts: [] };

export interface MaskOptions {
  /** Textes exacts jamais masqués (références citées avec leurs crochets, balises du délimiteur). */
  protect?: readonly string[];
}

/** Résultat d'un masquage. `table` ne doit jamais être gardée, écrite ni envoyée. */
export interface TextMask {
  text: string;
  /** Étiquette → texte d'origine (pour une personne : son nom). */
  table: ReadonlyMap<string, string>;
  /** Étiquettes déjà écrites dans le texte d'origine (ni retraduites, ni signalées). */
  literals: ReadonlySet<string>;
  /** Nombre d'étiquettes distinctes posées, par genre. */
  counts: Record<MaskKind, number>;
}

const PREFIX: Readonly<Record<MaskKind, string>> = { person: 'Personne', email: 'Courriel', phone: 'Téléphone', amount: 'Montant', address: 'Adresse' };
const NAME_MIN_CHARS = 3;
/** Réponse du propriétaire (2026-11-19) : un nom de famille seul est masqué à partir de quatre lettres (« Martin » oui, « Roy » non). */
export const SURNAME_MIN_LETTERS = 4;
const NAME_MAX_WORDS = 12;

const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
const WORD = /[\p{L}\p{N}]+/gu;
/** Entre deux mots d'un même nom : un à trois signes qui ne sont ni lettre, ni chiffre, ni fin de ligne, ni séparateur de données. */
const NAME_GAP = /^[^\p{L}\p{N}\n\r|]{1,3}$/u;
/** Entre deux mots d'un nom écrit dans un autre ordre (« MARTIN Jean », « Martin, Jean ») : espace, virgule, trait d'union ou apostrophe seulement (jamais un point : « …Martin. Jean… » sont deux phrases). */
const PERMUTED_GAP = /^[ \u00A0\u202F,'’-]{1,3}$/u;

/** Espace, espace insécable, espace fine insécable. */
const SP = String.raw`   `;
/** Courriel : lettres accentuées comprises (« hélène@structure-exempleville.example »). */
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const DATE = /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g;
/** Téléphones : dix chiffres français (séparés ou non, espaces insécables compris), forme +33, forme internationale générale. */
const PHONE = new RegExp(
  String.raw`(?:\+|00)33[${SP}.-]?\(?0?\)?[${SP}.-]?[1-9](?:[${SP}.-]?\d{2}){4}|0[1-9](?:[${SP}.-]?\d{2}){4}|\+\d{1,3}(?:[${SP}.-]?\d{2,4}){2,5}`,
  'g',
);
/**
 * Nombre écrit : milliers séparés par une espace (insécable ou non), un point, une virgule ou une apostrophe
 * (« 12 500 », « 12.500,00 », « 1,234.56 », « 12'500 »), puis décimales ; sinon chiffres et décimales.
 */
const NUMBER = String.raw`\d{1,3}(?:[${SP}.,'’]\d{3})+(?!\d)(?:[.,]\d+)?|\d+(?:[.,]\d+)?`;
/** Devises, sans égard à la casse (« Euros », « EUROS », « eur », « chf »). */
const CURRENCY = String.raw`(?:[km]?€|[km]?[${SP}]?(?:eur|euros?)\b|\$|usd\b|£|gbp\b|chf\b)`;
const AMOUNT_AFTER = new RegExp(String.raw`-?(?:${NUMBER})[${SP}]?${CURRENCY}(?:[${SP}](?:HT|TTC)\b)?`, 'gi');
const AMOUNT_BEFORE = new RegExp(String.raw`(?:€|\$|£|(?:eur|usd|gbp|chf)\b)[${SP}]?(?:${NUMBER})`, 'gi');
const BARE_NUMBER = new RegExp(NUMBER, 'g');
const STREET = /\d{1,4}(?:[ ]?(?:bis|ter))?,?[ ]+(?:rue|avenue|av\.|boulevard|bd|place|chemin|impasse|allée|route|quai|cours|square|passage|faubourg)[ ]+/giu;
const STREET_PARTICLES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'aux', 'au', 'à', 'sur', 'sous', 'en', 'et', 'd', 'l']);
const POSTCODE_CITY = /^,?[ ]+\d{5}[ ]+\p{Lu}[\p{L}'’-]*(?:[ -]\p{Lu}[\p{L}'’-]*)*/u;
const STREET_WORD = /^([ ]?)([\p{L}][\p{L}'’-]*)/u;

interface Hit {
  start: number;
  end: number;
  kind: MaskKind;
  /** Identité de la donnée : deux occurrences de même clé reçoivent la même étiquette. */
  key: string;
  /** Texte de retraduction imposé (nom de la personne) ; sinon l'écriture de la première occurrence. */
  original?: string;
}

/**
 * Lectures possibles d'un nombre écrit, la plus probable d'abord. Espaces et apostrophes sont des séparateurs de
 * milliers ; avec un point **et** une virgule, le dernier des deux est la décimale ; un seul signe suivi d'exactement
 * trois chiffres se lit comme des milliers (« 12.500 » → 12500), avec la lecture décimale en second (12.5).
 */
function numberReadings(written: string): string[] {
  const s = written.replace(/[   '’]/g, '');
  const canon = (v: string): string => {
    const n = Number(v);
    return Number.isFinite(n) ? String(n) : v;
  };
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (last < 0) return [canon(s)];
  const mark = s[last]!;
  const other = mark === '.' ? ',' : '.';
  const decimal = canon(`${s.slice(0, last).replace(/[.,]/g, '')}.${s.slice(last + 1)}`);
  const grouped = canon(s.replace(/[.,]/g, ''));
  if (s.includes(other)) return [decimal];
  if (s.split(mark).length > 2) return [grouped];
  return s.length - last - 1 === 3 ? [grouped, decimal] : [decimal];
}

/** Forme d'un nombre écrit (identité d'un montant) : sa lecture la plus probable. */
const canonicalNumber = (written: string): string => numberReadings(written)[0]!;

const letters = (n: number): string => {
  let s = '';
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};
const lettersIndex = (s: string): number => [...s].reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0);

/** Mots courants après « Montant » qui ne sont jamais des étiquettes (« Montant HT », « Montant TTC », « Montant TVA »). */
const AMOUNT_WORDS = ['HT', 'TTC', 'TVA'] as const;
/** Étiquette numérotée : rang sans zéro initial (« Téléphone 06 » n'en est pas une). */
const LABEL_NUMBERED = /(Personne|Courriel|Téléphone|Adresse)[  ]([1-9]\d{0,8})(?![\p{L}\p{N}])/gu;
const LABEL_LETTERED = new RegExp(String.raw`Montant[  ](?!(?:${AMOUNT_WORDS.join('|')})(?![\p{L}\p{N}]))([A-Z]{1,3})(?![\p{L}\p{N}])`, 'gu');
const kindOfPrefix = (prefix: string): MaskKind => MASK_KINDS.find((k) => PREFIX[k] === prefix)!;
const labelOf = (kind: MaskKind, rank: number) => `${PREFIX[kind]} ${kind === 'amount' ? letters(rank) : rank}`;
/** Rang suivant d'un genre ; pour un montant, saute les rangs dont les lettres sont un mot courant (« HT »). */
function nextRank(kind: MaskKind, rank: number): number {
  let next = rank + 1;
  while (kind === 'amount' && (AMOUNT_WORDS as readonly string[]).includes(letters(next))) next += 1;
  return next;
}

interface WrittenLabel {
  start: number;
  end: number;
  kind: MaskKind;
  rank: number;
  label: string;
}

/** Étiquettes écrites dans un texte (forme exacte de ce poste), dans l'ordre. */
function writtenLabels(text: string): WrittenLabel[] {
  const out: WrittenLabel[] = [];
  for (const m of text.matchAll(LABEL_NUMBERED)) {
    const kind = kindOfPrefix(m[1]!);
    const rank = Number(m[2]);
    out.push({ start: m.index, end: m.index + m[0].length, kind, rank, label: labelOf(kind, rank) });
  }
  for (const m of text.matchAll(LABEL_LETTERED)) out.push({ start: m.index, end: m.index + m[0].length, kind: 'amount', rank: lettersIndex(m[1]!), label: `Montant ${m[1]!}` });
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Étiquettes du texte à respecter. Une écriture comme « Téléphone 06 12 34 56 78 », « Adresse 12 rue Victor Hugo » ou
 * « Personne 12 500 € » n'en est **pas** une : dès qu'une donnée reconnue (téléphone, adresse, montant, courriel)
 * déborde de la portée de l'étiquette, l'étiquette est abandonnée et la donnée est masquée en entier.
 */
function keptLabels(text: string, patterns: readonly Hit[]): WrittenLabel[] {
  return writtenLabels(text).filter((l) => !patterns.some((h) => h.start < l.end && l.start < h.end && (h.start < l.start || h.end > l.end)));
}

function protectedSpans(text: string, protect: readonly string[], labels: readonly WrittenLabel[]): [number, number][] {
  const spans: [number, number][] = [];
  for (const raw of protect) {
    const literal = raw.normalize('NFC');
    if (!literal) continue;
    for (let at = text.indexOf(literal); at >= 0; at = text.indexOf(literal, at + literal.length)) spans.push([at, at + literal.length]);
  }
  for (const m of text.matchAll(DATE)) spans.push([m.index, m.index + m[0].length]);
  for (const l of labels) spans.push([l.start, l.end]);
  return spans.sort((a, b) => a[0] - b[0]);
}

/** Morceau d'une donnée rogné par une zone protégée ou par un masquage voisin : masqué pour lui-même, retraduit par son propre texte. */
function fragment(text: string, h: Hit, start: number, end: number): Hit | null {
  while (start < end && /[\s,;:.'’|-]/u.test(text[start]!)) start += 1;
  while (end > start && /[\s,;:|]/u.test(text[end - 1]!)) end -= 1;
  const piece = text.slice(start, end);
  if (!/[\p{L}\p{N}]/u.test(piece)) return null;
  return { start, end, kind: h.kind, key: `${h.key}~${piece}` };
}

/** Une donnée qui chevauche une zone protégée est **rognée**, jamais abandonnée : ce qui dépasse de la zone est masqué. */
function outsideGuards(text: string, h: Hit, guarded: readonly [number, number][]): Hit[] {
  const over = guarded.filter(([s, e]) => h.start < e && s < h.end);
  if (over.length === 0) return [h];
  const out: Hit[] = [];
  let at = h.start;
  for (const [s, e] of over) {
    if (s > at) {
      const piece = fragment(text, h, at, Math.min(s, h.end));
      if (piece) out.push(piece);
    }
    at = Math.max(at, e);
  }
  if (at < h.end) {
    const piece = fragment(text, h, at, h.end);
    if (piece) out.push(piece);
  }
  return out;
}

const lettersCount = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/**
 * Noms de famille d'une écriture connue de plusieurs mots : la partie avant la virgule (« Martin, Jean ») ; sinon les mots
 * tout en capitales (« MARTIN Jean ») ; sinon ce qui suit le premier mot (« de La Tour ») et le dernier mot (« Tour »).
 * Une écriture d'un seul mot n'a pas de nom de famille distinct.
 */
function surnamesOf(name: string): string[] {
  const trimmed = name.trim();
  const comma = trimmed.indexOf(',');
  if (comma > 0 && trimmed.slice(comma + 1).trim()) return [trimmed.slice(0, comma)];
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length < 2) return [];
  const upper = words.filter((w) => lettersCount(w) >= 2 && w === w.toUpperCase() && w !== w.toLowerCase());
  if (upper.length > 0 && upper.length < words.length) return [upper.join(' ')];
  return [words.slice(1).join(' '), words[words.length - 1]!];
}

function personHits(text: string, people: KnownData['people']): Hit[] {
  interface Candidate {
    words: string[];
    group: number;
    original: string;
  }
  /** Nombre de mots → mots triés (un nom et ses permutations) → noms connus, dans l'ordre de la liste. */
  const bySize = new Map<number, Map<string, Candidate[]>>();
  /** Nom de famille seul : nombre de mots → mots dans l'ordre écrit → personnes qui le portent. */
  const surnames = new Map<number, Map<string, Set<number>>>();
  people.forEach((group, index) => {
    const original = (group[0] ?? '').trim();
    for (const name of group) {
      const key = normalizeLabel(name);
      const words = key ? key.split(' ') : [];
      if (key.replace(/ /g, '').length < NAME_MIN_CHARS || words.length > NAME_MAX_WORDS) continue;
      const sized = bySize.get(words.length) ?? new Map<string, Candidate[]>();
      const sorted = [...words].sort().join(' ');
      sized.set(sorted, [...(sized.get(sorted) ?? []), { words, group: index, original: original || name.trim() }]);
      bySize.set(words.length, sized);
      for (const surname of surnamesOf(name)) {
        const folded = normalizeLabel(surname);
        if (!folded || lettersCount(folded) < SURNAME_MIN_LETTERS) continue;
        const n = folded.split(' ').length;
        const sizedSurnames = surnames.get(n) ?? new Map<string, Set<number>>();
        sizedSurnames.set(folded, (sizedSurnames.get(folded) ?? new Set<number>()).add(index));
        surnames.set(n, sizedSurnames);
      }
    }
  });
  if (bySize.size === 0) return [];
  const originalOf = (group: number) => (people[group]![0] ?? '').trim() || people[group]!.find((n) => n.trim())!.trim();
  /** Le nom le plus long d'abord ; à longueur égale, le nom entier avant le nom de famille seul. */
  const sizes = [...new Set([...bySize.keys(), ...surnames.keys()])].sort((a, b) => b - a);

  // Mots du texte, chacun découpé comme le fait `normalizeLabel` (« Cœur » → « coeur »).
  const tokens: { start: number; end: number; folded: string }[] = [];
  for (const m of text.matchAll(WORD)) {
    const folded = normalizeLabel(m[0]);
    if (folded && !folded.includes(' ')) tokens.push({ start: m.index, end: m.index + m[0].length, folded });
    else if (folded) tokens.push({ start: m.index, end: m.index + m[0].length, folded: folded.replace(/ /g, '') });
  }
  const hits: Hit[] = [];
  /** Fin du dernier nom entier trouvé : un nom de famille seul n'est pas cherché à l'intérieur (il est déjà masqué). */
  let fullEnd = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    for (const size of sizes) {
      if (i + size > tokens.length) continue;
      const gaps: string[] = [];
      for (let w = 1; w < size; w += 1) gaps.push(text.slice(tokens[i + w - 1]!.end, tokens[i + w]!.start));
      if (!gaps.every((g) => NAME_GAP.test(g))) continue;
      const written = tokens.slice(i, i + size).map((t) => t.folded);
      const end = tokens[i + size - 1]!.end;
      const candidates = bySize.get(size)?.get([...written].sort().join(' '));
      // L'ordre exact l'emporte ; sinon les mots d'un nom connu dans un autre ordre (« MARTIN Jean », « Martin, Jean »).
      const c = candidates && (candidates.find((x) => x.words.join(' ') === written.join(' ')) ?? (gaps.every((g) => PERMUTED_GAP.test(g)) ? candidates[0] : undefined));
      if (c) {
        hits.push({ start: tokens[i]!.start, end, kind: 'person', key: `p:${c.group}`, original: c.original });
        fullEnd = Math.max(fullEnd, end);
        break;
      }
      // Nom de famille seul (quatre lettres et plus), dans l'ordre écrit. Une seule personne le porte : son étiquette ;
      // plusieurs : une étiquette propre au nom, retraduite par le mot écrit (jamais attribuée à l'une d'elles).
      const surname = written.join(' ');
      const bearers = tokens[i]!.start >= fullEnd ? surnames.get(size)?.get(surname) : undefined;
      if (!bearers) continue;
      const only = bearers.size === 1 ? [...bearers][0]! : null;
      hits.push({ start: tokens[i]!.start, end, kind: 'person', key: only !== null ? `p:${only}` : `s:${surname}`, ...(only !== null ? { original: originalOf(only) } : {}) });
      break;
    }
  }
  return hits;
}

function patternHits(text: string, known: KnownData): Hit[] {
  const hits: Hit[] = [];
  for (const m of text.matchAll(EMAIL)) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'email', key: m[0].toLowerCase() });
  for (const m of text.matchAll(PHONE)) {
    if (isWordChar(text[m.index - 1]) || isWordChar(text[m.index + m[0].length])) continue;
    const digits = m[0].replace(/\(0\)/g, '').replace(/[^\d+]/g, '').replace(/^(?:\+|00)33/, '0').replace(/^00/, '0');
    hits.push({ start: m.index, end: m.index + m[0].length, kind: 'phone', key: digits });
  }
  for (const pattern of [AMOUNT_AFTER, AMOUNT_BEFORE]) {
    const re = new RegExp(pattern.source, pattern.flags);
    for (let m = re.exec(text); m; m = re.exec(text)) {
      // Un tiret collé à un mot ou à un nombre (« 2026-11-18 500 € ») n'est pas un signe moins.
      const start = text[m.index] === '-' && isWordChar(text[m.index - 1]) ? m.index + 1 : m.index;
      const end = m.index + m[0].length;
      const before = text[start - 1];
      if (isWordChar(before) || before === '.' || before === ',') {
        // Collé à un mot ou à un autre nombre (« A12 500 € ») : dans le doute, la suite est relue après le premier groupe de chiffres.
        const skip = /^\D*\d+/.exec(text.slice(start, end));
        re.lastIndex = start + (skip ? skip[0].length : 1);
        continue;
      }
      const written = text.slice(start, end);
      const number = new RegExp(NUMBER).exec(written)![0];
      const unit = /[km](?=\s?(?:€|eur))/i.exec(written)?.[0].toLowerCase() ?? '';
      hits.push({ start, end, kind: 'amount', key: `${written.startsWith('-') ? '-' : ''}${canonicalNumber(number)}${unit}` });
    }
  }
  const amounts = new Set(known.amounts.filter((n) => Number.isFinite(n)).map((n) => String(Math.abs(n))));
  if (amounts.size > 0) {
    for (const m of text.matchAll(BARE_NUMBER)) {
      const before = text[m.index - 1];
      const after = text[m.index + m[0].length];
      // Ni au milieu d'un mot, d'un nombre plus long ou d'une référence (« A-50 », « 1.50.2 »).
      if (isWordChar(before) || isWordChar(after) || before === '.' || before === ',' || before === '/' || after === '/') continue;
      if (before === '-' && isWordChar(text[m.index - 2])) continue;
      if (after === '-' && isWordChar(text[m.index + m[0].length + 1])) continue;
      // Dans le doute entre deux lectures (« 12.500 » : 12500 ou 12,5), l'une des deux suffit à masquer.
      const value = numberReadings(m[0]).find((v) => amounts.has(v));
      if (value !== undefined) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'amount', key: value });
    }
  }
  for (const m of text.matchAll(STREET)) {
    if (isWordChar(text[m.index - 1])) continue;
    let end = m.index + m[0].length;
    let named = false;
    for (let n = 0; n < 8; n += 1) {
      const w = STREET_WORD.exec(text.slice(end));
      if (!w || (n > 0 && w[1] === '')) break;
      const word = w[2]!;
      const particle = STREET_PARTICLES.has(word.toLowerCase().replace(/['’].*$/, ''));
      const capital = /^\p{Lu}/u.test(word);
      if (named && !particle && !capital) break;
      end += w[0].length;
      if (!particle || /['’]./.test(word)) named = true;
    }
    if (!named) continue;
    // Une particule laissée en fin (« rue de la Paix et ») n'appartient pas à l'adresse.
    for (let tail = /[ ]+([\p{L}]+)$/u.exec(text.slice(m.index, end)); tail && STREET_PARTICLES.has(tail[1]!.toLowerCase()); tail = /[ ]+([\p{L}]+)$/u.exec(text.slice(m.index, end))) end -= tail[0].length;
    const city = POSTCODE_CITY.exec(text.slice(end));
    if (city) end += city[0].length;
    hits.push({ start: m.index, end, kind: 'address', key: normalizeLabel(text.slice(m.index, end)) });
  }
  return hits;
}

export function maskText(raw: string, known: KnownData, options: MaskOptions = {}): TextMask {
  // Forme composée d'abord (I2) : un texte en accents décomposés porterait sinon des noms et des étiquettes non reconnus.
  const text = raw.normalize('NFC');
  const patterns = patternHits(text, known);
  const labelsKept = keptLabels(text, patterns);
  const literals = new Set(labelsKept.map((l) => l.label));
  const highest: Record<MaskKind, number> = { person: 0, email: 0, phone: 0, amount: 0, address: 0 };
  for (const l of labelsKept) if (Number.isSafeInteger(l.rank)) highest[l.kind] = Math.max(highest[l.kind], l.rank);
  const guarded = protectedSpans(text, options.protect ?? [], labelsKept);
  // Le plus tôt d'abord ; au même départ, le plus long (un courriel l'emporte sur le nom qu'il contient).
  const hits = [...patterns, ...personHits(text, known.people)].flatMap((h) => outsideGuards(text, h, guarded)).sort((a, b) => a.start - b.start || b.end - a.end);

  const table = new Map<string, string>();
  const labels = new Map<string, string>();
  const counts: Record<MaskKind, number> = { person: 0, email: 0, phone: 0, amount: 0, address: 0 };
  const rank: Record<MaskKind, number> = { ...highest };
  let out = '';
  let at = 0;
  for (let n = 0; n < hits.length; n += 1) {
    const found = hits[n]!;
    // Deux données qui se chevauchent (« Marie Paul » puis « Paul Durand ») : ce qui dépasse de la première est masqué aussi,
    // sauf si une donnée entière qui commence plus loin le couvre déjà (« Jean Martin, Jean Martin »).
    let h: Hit | null = found;
    if (found.start < at) {
      h = found.end > at ? fragment(text, found, at, found.end) : null;
      for (let k = n + 1; h && k < hits.length && hits[k]!.start <= h.start; k += 1) if (hits[k]!.start >= at && hits[k]!.end >= h.end) h = null;
    }
    if (!h) continue;
    const id = `${h.kind}|${h.key}`;
    let label = labels.get(id);
    if (!label) {
      counts[h.kind] += 1;
      rank[h.kind] = nextRank(h.kind, rank[h.kind]);
      label = labelOf(h.kind, rank[h.kind]);
      labels.set(id, label);
      table.set(label, h.original ?? text.slice(h.start, h.end));
    }
    out += text.slice(at, h.start) + label;
    at = h.end;
  }
  return { text: out + text.slice(at), table, literals, counts };
}

/** Retraduit les étiquettes d'un texte ; une étiquette inconnue reste telle quelle et est rendue dans `unknown`. */
export function unmaskText(raw: string, mask: Pick<TextMask, 'table' | 'literals'>): { text: string; unknown: string[] } {
  const text = raw.normalize('NFC');
  const unknown: string[] = [];
  const back = (written: string, label: string): string => {
    const original = mask.table.get(label);
    if (original !== undefined) return original;
    if (!mask.literals.has(label) && !unknown.includes(label)) unknown.push(label);
    return written;
  };
  // Un seul passage, dans l'ordre du texte, pour que les étiquettes inconnues soient citées dans leur ordre d'apparition.
  const any = new RegExp(`${LABEL_NUMBERED.source}|${LABEL_LETTERED.source}`, 'gu');
  const out = text.replace(any, (written: string, prefix: string | undefined, rank: string | undefined, lettered: string | undefined) =>
    back(written, prefix !== undefined ? `${prefix} ${Number(rank)}` : `Montant ${lettered!}`),
  );
  return { text: out, unknown };
}

/** Mention ajoutée à une réponse qui cite une étiquette que le poste n'a pas posée. */
export const UNKNOWN_LABEL_NOTE = (labels: readonly string[]): string =>
  `Étiquette${labels.length > 1 ? 's' : ''} que ce poste n’a pas posée${labels.length > 1 ? 's' : ''}, laissée${labels.length > 1 ? 's' : ''} telle${labels.length > 1 ? 's' : ''} quelle${labels.length > 1 ? 's' : ''} : ${labels.map((l) => `« ${l} »`).join(', ')}.`;

function deepUnmask(value: unknown, mask: Pick<TextMask, 'table' | 'literals'>, unknown: string[]): unknown {
  if (typeof value === 'string') {
    const r = unmaskText(value, mask);
    for (const u of r.unknown) if (!unknown.includes(u)) unknown.push(u);
    return r.text;
  }
  if (Array.isArray(value)) return value.map((v) => deepUnmask(v, mask, unknown));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepUnmask(v, mask, unknown)]));
  return value;
}

/**
 * Retraduit une réponse brute (JSON dans ses valeurs, sinon texte simple) et rend **à part** les étiquettes que ce poste
 * n'a pas posées, sans rien ajouter au texte : à l'appelant de refuser ou de dire (relance 1, M6 : une étiquette
 * inconnue n'est jamais écrite dans un champ ni dans une proposition).
 */
export function unmaskReplyChecked(raw: string, mask: Pick<TextMask, 'table' | 'literals'>): { text: string; unknown: string[] } {
  const json = extractJsonObject(raw);
  if (json && typeof json === 'object' && !Array.isArray(json)) {
    const unknown: string[] = [];
    return { text: JSON.stringify(deepUnmask(json, mask, unknown)), unknown };
  }
  return unmaskText(raw, mask);
}

/** Étiquettes déjà écrites dans un texte (forme exacte de ce poste) : elles ne sont pas « inconnues » dans une réponse. */
export function labelsWrittenIn(text: string): ReadonlySet<string> {
  return maskText(text, NO_KNOWN_DATA).literals;
}

/**
 * Retraduit la réponse brute d'un assistant. Une réponse JSON est retraduite **dans ses valeurs** puis réécrite (un nom
 * qui porte un guillemet ne casse pas le JSON) ; la mention d'une étiquette inconnue rejoint son champ `answer` s'il
 * existe. Une réponse en texte simple est retraduite telle quelle, la mention en dernière ligne.
 */
export function unmaskReply(raw: string, mask: Pick<TextMask, 'table' | 'literals'>): string {
  const json = extractJsonObject(raw);
  if (json && typeof json === 'object' && !Array.isArray(json)) {
    const unknown: string[] = [];
    const out = deepUnmask(json, mask, unknown) as Record<string, unknown>;
    if (unknown.length && typeof out.answer === 'string') out.answer = `${out.answer}\n\n${UNKNOWN_LABEL_NOTE(unknown)}`;
    return JSON.stringify(out);
  }
  const r = unmaskText(raw, mask);
  return r.unknown.length ? `${r.text}\n\n${UNKNOWN_LABEL_NOTE(r.unknown)}` : r.text;
}

const NOUNS: Readonly<Record<MaskKind, [string, string]>> = {
  person: ['personne', 'personnes'],
  email: ['adresse de courriel', 'adresses de courriel'],
  phone: ['téléphone', 'téléphones'],
  amount: ['montant', 'montants'],
  address: ['adresse postale', 'adresses postales'],
};

export const MASK_NOTICE_KEPT_HERE = 'La correspondance entre les étiquettes et les vraies valeurs reste dans la mémoire de ce poste le temps de la demande : elle n’est ni envoyée ni enregistrée. La réponse est retraduite sur ce poste.';
export const MASK_NOTICE_LIMIT =
  'Ne sont reconnus que les noms connus de ce poste (liste des personnes, comptes, champs « personne » du projet), écrits en entier ou par leur seul nom de famille de quatre lettres et plus, les adresses de courriel, les téléphones, les montants et les adresses postales de forme courante : relisez le texte exact ci-dessous avant de confirmer.';

/** Mentions de l'aperçu : ce qui a été remplacé (nombres seulement, jamais une valeur). */
export function maskNotices(mask: Pick<TextMask, 'counts'>): string[] {
  const parts = MASK_KINDS.filter((k) => mask.counts[k] > 0).map((k) => `${mask.counts[k]} ${NOUNS[k][mask.counts[k] > 1 ? 1 : 0]}`);
  return [
    parts.length
      ? `Avant l’envoi, ce poste a remplacé par des étiquettes (« Personne 1 », « Montant A »…) : ${parts.join(', ')}.`
      : 'Masquage avant l’envoi : aucun nom connu, courriel, téléphone, montant ni adresse postale reconnu dans le texte qui part.',
    ...(parts.length ? [MASK_NOTICE_KEPT_HERE] : []),
    MASK_NOTICE_LIMIT,
  ];
}
