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
 * - **même personne, même étiquette** : l'appelant passe les écritures d'une même personne dans un même groupe (regroupées
 *   par la liste des personnes, `personResolver`) ; l'étiquette est retraduite par la première écriture du groupe ;
 * - **chercher un nom dans un texte** n'est pas comparer deux noms : la recherche se fait en mots entiers sur la forme de
 *   `normalizeLabel` (`domain/text.ts`, règle existante CH-12 : casse, accents, ponctuation), pour qu'une variante de casse
 *   d'un nom connu ne parte jamais en clair ; aucune règle de comparaison nouvelle. Le nom le plus long d'abord ;
 * - un nom d'une ou deux lettres n'est pas cherché (il masquerait des mots ordinaires) ; un prénom ou un nom de famille
 *   écrit seul n'est pas reconnu : seules les écritures connues en entier le sont ;
 * - montants : tout nombre suivi ou précédé d'une devise, et tout nombre égal à un montant connu du projet ; un autre
 *   nombre (date, quantité, référence) reste ;
 * - zones protégées, jamais masquées : les textes exacts passés dans `protect` (références citées « [A-12] », balises du
 *   délimiteur) et les dates ;
 * - un texte qui porte déjà « Personne 3 » ou « Montant B » : les étiquettes neuves commencent après, celles du texte ne
 *   sont ni retraduites ni signalées ; une étiquette inconnue dans une réponse reste telle quelle, avec une mention.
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
const NAME_MAX_WORDS = 12;

const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
const WORD = /[\p{L}\p{N}]+/gu;
/** Entre deux mots d'un même nom : un à trois signes qui ne sont ni lettre, ni chiffre, ni fin de ligne, ni séparateur de données. */
const NAME_GAP = /^[^\p{L}\p{N}\n\r|]{1,3}$/u;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const DATE = /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g;
/** Téléphones : dix chiffres français (séparés ou non), forme +33, forme internationale générale. */
const PHONE = /(?:\+|00)33[ .-]?\(?0?\)?[ .-]?[1-9](?:[ .-]?\d{2}){4}|0[1-9](?:[ .-]?\d{2}){4}|\+\d{1,3}(?:[ .-]?\d{2,4}){2,5}/g;
const NUMBER = String.raw`\d{1,3}(?:[   ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?`;
const CURRENCY = String.raw`(?:[kKmM]?€|[kKmM]?\s?EUR\b|[kKmM]?\s?euros?\b|\$|USD\b|£|GBP\b|CHF\b)`;
const AMOUNT_AFTER = new RegExp(String.raw`-?(?:${NUMBER})[   ]?${CURRENCY}(?:[  ](?:HT|TTC)\b)?`, 'g');
const AMOUNT_BEFORE = new RegExp(String.raw`(?:€|\$|£)[  ]?(?:${NUMBER})`, 'g');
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

/** Forme d'un nombre écrit : espaces retirés, virgule en point, zéros de fin de décimale retirés. */
function canonicalNumber(written: string): string {
  const s = written.replace(/[   ]/g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? String(n) : s;
}

const letters = (n: number): string => {
  let s = '';
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};
const lettersIndex = (s: string): number => [...s].reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0);

const LABEL_NUMBERED = /(Personne|Courriel|Téléphone|Adresse)[  ](\d+)(?![\p{L}\p{N}])/gu;
const LABEL_LETTERED = /Montant[  ]([A-Z]{1,3})(?![\p{L}\p{N}])/gu;
const kindOfPrefix = (prefix: string): MaskKind => MASK_KINDS.find((k) => PREFIX[k] === prefix)!;
const labelOf = (kind: MaskKind, rank: number) => `${PREFIX[kind]} ${kind === 'amount' ? letters(rank) : rank}`;

/** Étiquettes déjà écrites dans un texte, et le plus haut rang pris par genre. */
function existingLabels(text: string): { literals: Set<string>; highest: Record<MaskKind, number> } {
  const literals = new Set<string>();
  const highest: Record<MaskKind, number> = { person: 0, email: 0, phone: 0, amount: 0, address: 0 };
  for (const m of text.matchAll(LABEL_NUMBERED)) {
    const kind = kindOfPrefix(m[1]!);
    const rank = Number(m[2]);
    literals.add(labelOf(kind, rank));
    if (Number.isSafeInteger(rank)) highest[kind] = Math.max(highest[kind], rank);
  }
  for (const m of text.matchAll(LABEL_LETTERED)) {
    literals.add(`Montant ${m[1]!}`);
    highest.amount = Math.max(highest.amount, lettersIndex(m[1]!));
  }
  return { literals, highest };
}

function protectedSpans(text: string, protect: readonly string[]): [number, number][] {
  const spans: [number, number][] = [];
  for (const literal of protect) {
    if (!literal) continue;
    for (let at = text.indexOf(literal); at >= 0; at = text.indexOf(literal, at + literal.length)) spans.push([at, at + literal.length]);
  }
  for (const m of text.matchAll(DATE)) spans.push([m.index, m.index + m[0].length]);
  for (const m of text.matchAll(LABEL_NUMBERED)) spans.push([m.index, m.index + m[0].length]);
  for (const m of text.matchAll(LABEL_LETTERED)) spans.push([m.index, m.index + m[0].length]);
  return spans;
}

function personHits(text: string, people: KnownData['people']): Hit[] {
  /** Premier mot (forme de comparaison) → noms qui commencent par lui, le plus long d'abord. */
  const byFirst = new Map<string, { words: string[]; group: number; original: string }[]>();
  people.forEach((group, index) => {
    const original = (group[0] ?? '').trim();
    for (const name of group) {
      const key = normalizeLabel(name);
      const words = key ? key.split(' ') : [];
      if (key.replace(/ /g, '').length < NAME_MIN_CHARS || words.length > NAME_MAX_WORDS) continue;
      const list = byFirst.get(words[0]!) ?? [];
      list.push({ words, group: index, original: original || name.trim() });
      byFirst.set(words[0]!, list);
    }
  });
  if (byFirst.size === 0) return [];
  for (const list of byFirst.values()) list.sort((a, b) => b.words.length - a.words.length || b.words.join(' ').length - a.words.join(' ').length);

  // Mots du texte, chacun découpé comme le fait `normalizeLabel` (« Cœur » → « coeur »).
  const tokens: { start: number; end: number; folded: string }[] = [];
  for (const m of text.matchAll(WORD)) {
    const folded = normalizeLabel(m[0]);
    if (folded && !folded.includes(' ')) tokens.push({ start: m.index, end: m.index + m[0].length, folded });
    else if (folded) tokens.push({ start: m.index, end: m.index + m[0].length, folded: folded.replace(/ /g, '') });
  }
  const hits: Hit[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const candidates = byFirst.get(tokens[i]!.folded);
    if (!candidates) continue;
    for (const c of candidates) {
      let ok = i + c.words.length <= tokens.length;
      for (let w = 1; ok && w < c.words.length; w += 1) {
        ok = tokens[i + w]!.folded === c.words[w] && NAME_GAP.test(text.slice(tokens[i + w - 1]!.end, tokens[i + w]!.start));
      }
      if (!ok) continue;
      hits.push({ start: tokens[i]!.start, end: tokens[i + c.words.length - 1]!.end, kind: 'person', key: `p:${c.group}`, original: c.original });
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
  for (const re of [AMOUNT_AFTER, AMOUNT_BEFORE]) {
    for (const m of text.matchAll(re)) {
      const before = text[m.index - 1];
      if (isWordChar(before) || before === '.' || before === ',') continue;
      const number = new RegExp(NUMBER).exec(m[0])![0];
      const unit = /[kKmM](?=\s?(?:€|EUR|euro))/.exec(m[0])?.[0].toLowerCase() ?? '';
      hits.push({ start: m.index, end: m.index + m[0].length, kind: 'amount', key: `${m[0].trimStart().startsWith('-') ? '-' : ''}${canonicalNumber(number)}${unit}` });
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
      const value = canonicalNumber(m[0]);
      if (amounts.has(value)) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'amount', key: value });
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

export function maskText(text: string, known: KnownData, options: MaskOptions = {}): TextMask {
  const { literals, highest } = existingLabels(text);
  const guarded = protectedSpans(text, options.protect ?? []);
  const free = (h: Hit) => !guarded.some(([s, e]) => h.start < e && s < h.end);
  // Le plus tôt d'abord ; au même départ, le plus long (un courriel l'emporte sur le nom qu'il contient).
  const hits = [...patternHits(text, known), ...personHits(text, known.people)].filter(free).sort((a, b) => a.start - b.start || b.end - a.end);

  const table = new Map<string, string>();
  const labels = new Map<string, string>();
  const counts: Record<MaskKind, number> = { person: 0, email: 0, phone: 0, amount: 0, address: 0 };
  let out = '';
  let at = 0;
  for (const h of hits) {
    if (h.start < at) continue;
    const id = `${h.kind}|${h.key}`;
    let label = labels.get(id);
    if (!label) {
      counts[h.kind] += 1;
      label = labelOf(h.kind, highest[h.kind] + counts[h.kind]);
      labels.set(id, label);
      table.set(label, h.original ?? text.slice(h.start, h.end));
    }
    out += text.slice(at, h.start) + label;
    at = h.end;
  }
  return { text: out + text.slice(at), table, literals, counts };
}

/** Retraduit les étiquettes d'un texte ; une étiquette inconnue reste telle quelle et est rendue dans `unknown`. */
export function unmaskText(text: string, mask: Pick<TextMask, 'table' | 'literals'>): { text: string; unknown: string[] } {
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
  'Ne sont reconnus que les noms connus de ce poste écrits en entier (liste des personnes, comptes, champs « personne » du projet), les adresses de courriel, les téléphones, les montants et les adresses postales de forme courante : relisez le texte exact ci-dessous avant de confirmer.';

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
